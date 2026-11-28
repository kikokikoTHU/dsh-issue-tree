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
  assert.equal(slugify('推流 断线重连'), '推流-断线重连')
  assert.equal(slugify('issues.md 自身'), 'issues.md-自身')
  assert.equal(slugify('   '), 'item')
  assert.equal(normalizeTitle('Fix： the  Bug'), normalizeTitle('fix the bug'))
})

test('addMany builds a section in one call and reports bad items', async () => {
  const service = await tempStore()
  const result = await service.addMany([
    { ref: 'root', title: 'shadow-of-playstation', originDir: 'D:\\github\\shadow-of-playstation' },
    { ref: 'group', parentRef: 'root', title: '任务' },
    { parentRef: 'group', title: 'T-01 task', externalRef: 'T-01' },
    { parentRef: 'group', title: 'T-02 task' },
    { parentRef: 'missing', title: 'orphan' },
    { parentRef: 'group', title: 't-01  task' },
  ], 'agent')

  assert.equal(result.created, 5)
  assert.equal(result.items[2].path, '/shadow-of-playstation/任务/t-01-task')
  assert.equal(result.items[4].error.code, 'parent-not-found')
  assert.ok(result.items[5].duplicateOf !== null, 'duplicate titles are reported, not refused')

  const snapshot = await service.snapshot()
  const root = snapshot.nodes.find((node) => node.title === 'shadow-of-playstation')
  assert.equal(root.originDir, 'D:\\github\\shadow-of-playstation')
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
  const root = await service.add({ title: 'shadow-of-playstation', originDir: 'D:\\github\\shadow-of-playstation' })
  const module = await service.add({ parent: root.id, title: '推流' })
  const task = await service.add({ parent: module.id, title: '断线重连' })
  await service.add({ parent: module.id, title: '自动降码率' })
  await service.add({ parent: task.id, title: '复现' })

  const snap = await service.snapshot()
  const index = buildIndex(snap.nodes)
  assert.equal(pathOf(index, task.id), '/shadow-of-playstation/推流/断线重连')
  assert.equal(resolveRef(index, '/shadow-of-playstation/推流').node.id, module.id)
  assert.equal(resolveRef(index, task.id).node.id, task.id)
  const stats = leafStats(index, module.id)
  assert.equal(stats.total, 2)
  assert.equal(stats.open, 2)

  const outline = await service.query({ depth: 3 })
  assert.equal(outline.rows[0].title, 'shadow-of-playstation')
  assert.ok(outline.rows.some((row) => row.path.endsWith('/断线重连')))
})

test('same-title siblings are reported as duplicates', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'Project' })
  await service.add({ parent: root.id, title: 'Fix the bug' })
  const second = await service.add({ parent: root.id, title: 'fix  the  bug' })
  assert.ok(second.duplicateOf !== null)
  assert.equal(second.path, '/project/fix-the-bug-2')
})

test('agents cannot complete; humans confirm review', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const task = await service.add({ parent: root.id, title: 'T' })

  await assert.rejects(() => service.update(task.id, { status: 'done' }, { by: 'agent' }), /agents cannot mark a node done/)

  const submitted = await service.done(task.id, { by: 'agent', summary: 'did it' })
  assert.equal(submitted.node.status, 'review')

  const confirmed = await service.review(task.id, 'confirm', { by: 'human' })
  assert.equal(confirmed.node.status, 'done')

  const again = await service.review(task.id, 'confirm', { by: 'human' }).catch((error) => error)
  assert.equal(again.code, 'invalid-status')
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

test('delete removes a subtree and undo brings it back', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const module = await service.add({ parent: root.id, title: 'M' })
  await service.add({ parent: module.id, title: 'T1' })
  await service.add({ parent: module.id, title: 'T2' })

  const removed = await service.remove(module.id, { by: 'human' })
  assert.equal(removed.removed, 3)
  let snap = await service.snapshot()
  assert.equal(snap.nodes.length, 1)
  assert.equal(snap.undo[0].kind, 'remove')

  const undone = await service.undo()
  assert.equal(undone.remaining, snap.undo.length - 1)
  snap = await service.snapshot()
  assert.equal(snap.nodes.length, 4)
})

test('undo on an empty history fails with undo-empty', async () => {
  const service = await tempStore()
  const error = await service.undo().catch((problem) => problem)
  assert.equal(error.code, 'undo-empty')
})

test('a schema-1 trash entry becomes an undo entry on read', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'issue-tree-migrate-'))
  const file = path.join(dir, 'tree.json')
  const now = new Date().toISOString()
  const root = {
    id: 'n_root', parentId: null, title: 'P', slug: 'p', body: '', status: 'open', order: 1,
    tags: [], priority: null, dueAt: null, links: [], steps: [], notes: [], review: null,
    blockSummary: null, originDir: null, sessionId: null, externalRef: null, archived: false,
    createdAt: now, updatedAt: now, doneAt: null, cancelledAt: null, activity: [],
  }
  const removed = { ...root, id: 'n_gone', title: 'Gone', slug: 'gone', order: 2 }
  await fs.writeFile(file, JSON.stringify({
    schema: 1,
    nodes: [root],
    trash: [{ id: 't_gone', deletedAt: now, by: 'human', rootId: 'n_gone', nodes: [removed] }],
    updatedAt: now,
  }), 'utf8')

  const service = new IssueTreeService({ storePath: file })
  let snapshot = await service.snapshot()
  assert.equal(snapshot.undo.length, 1)
  assert.equal(snapshot.undo[0].kind, 'remove')

  await service.undo()
  snapshot = await service.snapshot()
  assert.equal(snapshot.nodes.length, 2)
  assert.ok(snapshot.nodes.some((node) => node.id === 'n_gone'))
})

test('undo history is capped at ten operations', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  for (let index = 0; index < 12; index++) await service.add({ parent: root.id, title: `T${index}` })

  let snap = await service.snapshot()
  assert.equal(snap.undo.length, 10)

  await service.undo()
  snap = await service.snapshot()
  assert.equal(snap.nodes.length, 12)
  assert.equal(snap.undo.length, 9)
})

test('undo restores fields and moves', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const task = await service.add({ parent: root.id, title: 'T' })

  await service.update(task.id, { title: 'Renamed', status: 'doing' }, { by: 'human' })
  await service.undo()
  let snapshot = await service.snapshot()
  let node = snapshot.nodes.find((candidate) => candidate.id === task.id)
  assert.equal(node.title, 'T')
  assert.equal(node.status, 'open')

  const other = await service.add({ parent: root.id, title: 'Other' })
  await service.move(task.id, other.id)
  await service.undo()
  snapshot = await service.snapshot()
  node = snapshot.nodes.find((candidate) => candidate.id === task.id)
  assert.equal(node.parentId, root.id)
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
