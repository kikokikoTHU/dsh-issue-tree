import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { IssueTreeService } from '../lib/service.js'
import { buildIndex, pathOf, resolveRef, leafStats } from '../lib/tree.js'
import { orderAfter, orderBefore, orderBetween } from '../lib/order.js'
import { slugify, normalizeTitle } from '../lib/model.js'

async function tempStore() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'issue-tree-'))
  return new IssueTreeService({ storePath: path.join(dir, 'tree.json') })
}

test('slug and normalized titles', () => {
  assert.equal(slugify('Streaming / Reconnect!'), 'streaming-reconnect')
  assert.equal(slugify('notes offline-sync'), 'notes-offline-sync')
  assert.equal(slugify('issues.md 自身'), 'issues.md-自身')
  assert.equal(slugify('   '), 'item')
  assert.equal(normalizeTitle('Fix： the  Bug'), normalizeTitle('fix the bug'))
})

test('linkSession links a group with all descendants and can unlink', async () => {
  const service = await tempStore()
  await service.addMany([
    { ref: 'root', title: 'App' },
    { ref: 'group', parentRef: 'root', title: 'Module', kind: 'group' },
    { parentRef: 'group', title: 'Leaf A', kind: 'leaf' },
    { parentRef: 'group', title: 'Leaf B', kind: 'leaf' },
  ], 'human')
  const first = 'session-11111111-2222-3333-4444-555555555555'
  const second = 'session-99999999-2222-3333-4444-555555555555'
  assert.equal((await service.linkSession('/app/module', first, { by: 'human' })).linked, 3)
  const snapshot = await service.snapshot()
  const linkedNodes = snapshot.nodes.filter((node) => node.title !== 'App')
  assert.equal(linkedNodes.length, 3)
  assert.ok(linkedNodes.every((node) => node.sessionId === first))
  assert.equal((await service.linkSession('/app/module/leaf-a', second, { by: 'human' })).linked, 1)
  const relinked = await service.snapshot()
  assert.equal(relinked.nodes.filter((node) => node.sessionId === second).length, 1)
  assert.equal(relinked.nodes.filter((node) => node.sessionId === first).length, 2)
  await service.linkSession('/app/module', null, { by: 'human' })
  assert.ok((await service.snapshot()).nodes.every((node) => node.sessionId === null))
})

test('addMany builds a section in one call and reports bad items', async () => {
  const service = await tempStore()
  const result = await service.addMany([
    { ref: 'root', title: 'atlas-desk', originDir: 'D:\\github\\atlas-desk' },
    { ref: 'group', parentRef: 'root', title: '任务' },
    { parentRef: 'group', title: 'T-01 task', externalRef: 'T-01' },
    { parentRef: 'group', title: 'T-02 task' },
    { parentRef: 'missing', title: 'orphan' },
    { parentRef: 'group', title: 't-01  task' },
  ], 'agent')

  assert.equal(result.created, 5)
  assert.equal(result.items[2].path, '/atlas-desk/任务/t-01-task')
  assert.equal(result.items[4].error.code, 'parent-not-found')
  assert.ok(result.items[5].duplicateOf !== null, 'duplicate titles are reported, not refused')

  const snapshot = await service.snapshot()
  const root = snapshot.nodes.find((node) => node.title === 'atlas-desk')
  assert.equal(root.originDir, 'D:\\github\\atlas-desk')
})

test('order helpers keep a strict sequence', () => {
  const a = orderAfter(null)
  const b = orderAfter(a)
  const mid = orderBetween(a, b)
  assert.ok(a < mid && mid < b)
  assert.ok(orderBefore(a) < a)
})

test('tree index, paths, refs and rollup', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'atlas-desk', originDir: 'D:\\github\\atlas-desk' })
  const module = await service.add({ parent: root.id, title: 'notes' })
  const task = await service.add({ parent: module.id, title: 'offline-sync' })
  await service.add({ parent: module.id, title: 'merge' })
  await service.add({ parent: task.id, title: 'repro' })

  const snap = await service.snapshot()
  const index = buildIndex(snap.nodes)
  assert.equal(pathOf(index, task.id), '/atlas-desk/notes/offline-sync')
  assert.equal(resolveRef(index, '/atlas-desk/notes').node.id, module.id)
  assert.equal(resolveRef(index, task.id).node.id, task.id)
  const stats = leafStats(index, module.id)
  assert.equal(stats.total, 2)
  assert.equal(stats.open, 2)

  const outline = await service.query({ depth: 3 })
  assert.equal(outline.rows[0].title, 'atlas-desk')
  assert.ok(outline.rows.some((row) => row.path.endsWith('/offline-sync')))
})

test('add honors kind so a project root is a group', async () => {
  const service = await tempStore()
  const group = await service.add({ title: 'atlas-desk', kind: 'group' })
  const leaf = await service.add({ title: 'buy milk' })
  const snapshot = await service.snapshot()
  assert.equal(snapshot.nodes.find((node) => node.id === group.id).kind, 'group')
  assert.equal(snapshot.nodes.find((node) => node.id === leaf.id).kind, 'leaf')
  const child = await service.add({ parent: group.id, title: 'notes', kind: 'group' })
  assert.equal((await service.snapshot()).nodes.find((node) => node.id === child.id).kind, 'group')
})

test('a parent closes automatically when every descendant is done', async () => {
  const service = await tempStore()
  const group = await service.add({ title: 'atlas-desk', kind: 'group' })
  const first = await service.add({ parent: group.id, title: 'notes' })
  const second = await service.add({ parent: group.id, title: 'sync' })
  await service.done(first.id, { by: 'human' })
  assert.equal((await service.snapshot()).nodes.find((node) => node.id === group.id).status, 'open')
  await service.done(second.id, { by: 'human' })
  assert.equal((await service.snapshot()).nodes.find((node) => node.id === group.id).status, 'done')
  await service.update(first.id, { status: 'open' }, { by: 'human' })
  assert.equal((await service.snapshot()).nodes.find((node) => node.id === group.id).status, 'open')
})

test('reading a store reconciles a 100% group to done', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'issue-tree-'))
  const file = path.join(dir, 'tree.json')
  const stamp = '2026-01-01T00:00:00.000Z'
  const base = {
    tags: [], body: '', links: [], steps: [], notes: [], priority: null, dueAt: null,
    originDir: null, sessionId: null, externalRef: null, archived: false,
    createdAt: stamp, updatedAt: stamp,
  }
  await fs.writeFile(file, JSON.stringify({
    schema: 5,
    updatedAt: stamp,
    nodes: [
      { ...base, id: 'n_p', parentId: null, title: 'P', slug: 'p', kind: 'group', status: 'open', order: 1, doneAt: null, activity: [] },
      { ...base, id: 'n_c', parentId: 'n_p', title: 'C', slug: 'c', kind: 'leaf', status: 'done', order: 1, doneAt: stamp, activity: [] },
    ],
  }))
  const service = new IssueTreeService({ storePath: file })
  const snapshot = await service.snapshot()
  assert.equal(snapshot.nodes.find((node) => node.id === 'n_p').status, 'done')
})

test('same-title siblings are reported as duplicates', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'Project' })
  await service.add({ parent: root.id, title: 'Fix the bug' })
  const second = await service.add({ parent: root.id, title: 'fix  the  bug' })
  assert.ok(second.duplicateOf !== null)
  assert.equal(second.path, '/project/fix-the-bug-2')
})

test('done marks the node and appends the summary as a note', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const task = await service.add({ parent: root.id, title: 'T' })

  const submitted = await service.done(task.id, { by: 'agent', summary: 'did it' })
  assert.equal(submitted.node.status, 'done')

  const snapshot = await service.snapshot()
  const node = snapshot.nodes.find((candidate) => candidate.id === task.id)
  assert.equal(node.status, 'done')
  assert.ok(node.notes.some((note) => note.text === 'did it'))

  const reopened = await service.update(task.id, { status: 'open' }, { by: 'human' })
  assert.equal(reopened.node.status, 'open')
})

test('parent cannot be completed while descendants are open', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const module = await service.add({ parent: root.id, title: 'M' })
  await service.add({ parent: module.id, title: 'T' })
  await assert.rejects(() => service.update(module.id, { status: 'done' }, { by: 'human' }), /open descendants/)
})

test('move prevents cycles and reports descendant paths', async () => {
  const service = await tempStore()
  const a = await service.add({ title: 'a' })
  const b = await service.add({ parent: a.id, title: 'b' })
  const c = await service.add({ parent: b.id, title: 'c' })

  await assert.rejects(() => service.move(a.id, c.id), /cannot move inside itself/)

  const moved = await service.move(c.id, a.id, { index: 0 })
  assert.equal(moved.path, '/a/c')
  assert.equal(moved.descendants.length, 0)
})

test('delete removes a subtree for good', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const module = await service.add({ parent: root.id, title: 'M' })
  await service.add({ parent: module.id, title: 'T1' })
  await service.add({ parent: module.id, title: 'T2' })

  const removed = await service.remove(module.id, { by: 'human' })
  assert.equal(removed.removed, 3)
  const snap = await service.snapshot()
  assert.equal(snap.nodes.length, 1)
  assert.equal(snap.roots.length, 1)
})

test('removeCompleted deletes finished branches and keeps open work', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const doneParent = await service.add({ parent: root.id, title: 'DoneModule', status: 'done' })
  await service.add({ parent: doneParent.id, title: 'D1', status: 'done' })
  const mixed = await service.add({ parent: root.id, title: 'Mixed' })
  await service.add({ parent: mixed.id, title: 'D2', status: 'done' })
  await service.add({ parent: mixed.id, title: 'Open1' })

  const result = await service.removeCompleted()
  assert.equal(result.removed, 3)

  const snapshot = await service.snapshot()
  assert.deepEqual(snapshot.nodes.map((node) => node.title).sort(), ['Mixed', 'Open1', 'P'])
})

test('schema 1 and 2 documents still load their nodes', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'issue-tree-migrate-'))
  const now = new Date().toISOString()
  const root = {
    id: 'n_root', parentId: null, title: 'P', slug: 'p', body: '', status: 'open', order: 1,
    tags: [], priority: null, dueAt: null, links: [], steps: [], notes: [], review: null,
    blockSummary: null, originDir: null, sessionId: null, externalRef: null, archived: false,
    createdAt: now, updatedAt: now, doneAt: null, cancelledAt: null, activity: [],
  }
  for (const schema of [1, 2]) {
    const file = path.join(dir, `tree-${schema}.json`)
    const legacyStatus = schema === 1 ? 'cancelled' : 'review'
    const legacyNode = { ...root, status: legacyStatus }
    const legacy = schema === 1
      ? { schema, nodes: [legacyNode], trash: [], updatedAt: now }
      : { schema, nodes: [legacyNode], undo: [{ id: 'u1' }], updatedAt: now }
    await fs.writeFile(file, JSON.stringify(legacy), 'utf8')
    const service = new IssueTreeService({ storePath: file })
    const snapshot = await service.snapshot()
    assert.equal(snapshot.nodes.length, 1)
    assert.equal(snapshot.nodes[0].status, schema === 1 ? 'done' : 'open')
    assert.equal(snapshot.undo, undefined)
  }
})

test('the markdown mirror is rewritten after every mutation', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'issue-tree-mirror-'))
  const mirror = path.join(dir, 'issues.md')
  const service = new IssueTreeService({ storePath: path.join(dir, 'tree.json'), config: { mirrorPath: mirror } })
  const root = await service.add({ title: 'Project' })
  await service.add({ parent: root.id, title: 'Task', externalRef: 'T-01' })

  const text = await fs.readFile(mirror, 'utf8')
  assert.ok(text.includes('Project'))
  assert.ok(text.includes('T-01'))

  const health = await service.health()
  assert.equal(health.mirrorPath, mirror)
  assert.equal(health.mirrorError, null)
})
