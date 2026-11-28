import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'

import { apply } from '../index.js'

function fakeCtx() {
  const state = { tools: [], sections: [], routes: [], effects: [] }
  const ctx = {
    tools: { register(definition) { state.tools.push(definition); return () => {} } },
    systemPrompt: { section(section) { state.sections.push(section); return () => {} } },
    webServer: { register(route) { state.routes.push(route); return () => {} } },
    effect(fn) { const dispose = fn(); state.effects.push(dispose); return () => dispose?.() },
    inject(_deps, callback) { callback(ctx) },
    logger: { info() {}, warn() {} },
  }
  return { ctx, state }
}

function mockReq({ method = 'POST', url = '/api/issue-tree/rpc', body, headers = {} }) {
  const req = new Readable({ read() {} })
  req.method = method
  req.url = url
  req.headers = { host: '127.0.0.1:3080', 'x-issue-tree-client': '1', 'content-type': 'application/json', ...headers }
  if (body !== undefined) req.push(JSON.stringify(body))
  req.push(null)
  return req
}

function mockRes() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(text) { this.body = text ?? '' },
  }
}

async function callRoute(route, request) {
  const response = mockRes()
  await route.handler(request, response)
  return { status: response.status, payload: response.body ? JSON.parse(response.body) : null }
}

async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'issue-tree-plugin-'))
  const { ctx, state } = fakeCtx()
  apply(ctx, { storePath: path.join(dir, 'tree.json') })
  return state
}

test('the bundle registers nine tools, one prompt section and three routes', async () => {
  const state = await setup()
  assert.deepEqual(state.tools.map((tool) => tool.name), [
    'issue_tree_browse',
    'issue_tree_get',
    'issue_tree_add',
    'issue_tree_add_many',
    'issue_tree_update',
    'issue_tree_move',
    'issue_tree_done',
    'issue_tree_note',
    'issue_tree_link_session',
  ])
  for (const tool of state.tools) {
    assert.equal(typeof tool.description, 'string')
    assert.equal(tool.parameters.type, 'object')
    assert.equal(tool.output.schema.type, 'object')
    assert.equal(typeof tool.output.render, 'function')
    assert.equal(typeof tool.execute, 'function')
  }
  assert.equal(state.sections.length, 1)
  assert.equal(state.sections[0].name, 'issue-tree:guidance')
  assert.deepEqual(state.routes.map((route) => route.path), [
    '/api/issue-tree/rpc',
    '/api/issue-tree/health',
    '/api/issue-tree/export',
  ])
})

test('the rpc route adds, reads back and rejects a foreign origin', async () => {
  const state = await setup()
  const rpc = state.routes.find((route) => route.path === '/api/issue-tree/rpc')

  const added = await callRoute(rpc, mockReq({ body: { op: 'add', args: { title: 'atlas-desk', by: 'human' } } }))
  assert.equal(added.status, 200)
  assert.equal(added.payload.ok, true)
  const id = added.payload.value.id
  assert.equal(added.payload.value.path, '/atlas-desk')

  const child = await callRoute(rpc, mockReq({ body: { op: 'add', args: { parent: id, title: 'notes' } } }))
  assert.equal(child.payload.value.path, '/atlas-desk/notes')

  const snapshot = await callRoute(rpc, mockReq({ body: { op: 'snapshot' } }))
  assert.equal(snapshot.payload.value.nodes.length, 2)
  assert.equal(snapshot.payload.value.stats.open, 2)

  const forbidden = await callRoute(rpc, mockReq({ body: { op: 'snapshot' }, headers: { origin: 'https://evil.example' } }))
  assert.equal(forbidden.status, 403)

  const missingHeader = await callRoute(rpc, mockReq({ body: { op: 'snapshot' }, headers: { 'x-issue-tree-client': '' } }))
  assert.equal(missingHeader.status, 403)

  const unknown = await callRoute(rpc, mockReq({ body: { op: 'nope' } }))
  assert.equal(unknown.status, 400)
})

test('tools write through the same service the route reads', async () => {
  const state = await setup()
  const add = state.tools.find((tool) => tool.name === 'issue_tree_add')
  const browse = state.tools.find((tool) => tool.name === 'issue_tree_browse')
  const done = state.tools.find((tool) => tool.name === 'issue_tree_done')

  const added = await add.execute({ title: 'P' }, {})
  assert.equal(added.path, '/p')
  const child = await add.execute({ parent: added.id, title: 'T' }, {})

  await assert.rejects(() => add.execute({ title: '' }, {}), /title/)

  const listed = await browse.execute({ depth: 2 }, {})
  assert.ok(listed.rows.some((row) => row.path === '/p/t'))

  const submitted = await done.execute({ ref: child.id, summary: 'did it' }, {})
  assert.equal(submitted.node.status, 'done')

  const rpc = state.routes.find((route) => route.path === '/api/issue-tree/rpc')
  const snapshot = await callRoute(rpc, mockReq({ body: { op: 'snapshot' } }))
  assert.equal(snapshot.payload.value.stats.done, 2, 'the child and its now-complete parent')
})

test('the export route serves markdown', async () => {
  const state = await setup()
  const rpc = state.routes.find((route) => route.path === '/api/issue-tree/rpc')
  await callRoute(rpc, mockReq({ body: { op: 'add', args: { title: 'P' } } }))
  await callRoute(rpc, mockReq({ body: { op: 'add', args: { parent: '/p', title: 'T-05 task', externalRef: 'T-05' } } }))

  const route = state.routes.find((item) => item.path === '/api/issue-tree/export')
  const response = mockRes()
  await route.handler(mockReq({ method: 'GET', url: '/api/issue-tree/export' }), response)
  assert.equal(response.status, 200)
  assert.ok(response.body.includes('T-05'))
  assert.ok(response.body.includes('- [ ]'))
})
