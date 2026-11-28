import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { IssueTreeService } from '../lib/service.js'
import { parseIssuesMarkdown } from '../lib/markdown.js'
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
  assert.equal(slugify('   '), 'item')
  assert.equal(normalizeTitle('Fix： the  Bug'), normalizeTitle('fix the bug'))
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

test('delete sends a subtree to trash and restore brings it back', async () => {
  const service = await tempStore()
  const root = await service.add({ title: 'P' })
  const module = await service.add({ parent: root.id, title: 'M' })
  await service.add({ parent: module.id, title: 'T1' })
  await service.add({ parent: module.id, title: 'T2' })

  const removed = await service.remove(module.id, { by: 'human' })
  assert.equal(removed.removed, 3)
  let snap = await service.snapshot()
  assert.equal(snap.nodes.length, 1)
  assert.equal(snap.trash.length, 1)

  const restored = await service.restore(removed.trashId)
  assert.equal(restored.restored, 3)
  snap = await service.snapshot()
  assert.equal(snap.nodes.length, 4)
})

test('import from issues.md is idempotent by external ref', async () => {
  const service = await tempStore()
  const markdown = `# Issues（本地）

## 任务 · 现在就能做

- [ ] \`T-01\` **公开仓库前清理 git 历史**：用 filter-repo 重写
- [x] \`T-07\` **删掉两个字段**：已删除

## 待决问题

- [ ] \`OQ-05\` **音频**：WASAPI 还是 SDL？→ 已定：cpal
`
  const preview = await service.importPreview(markdown, 'D:\\github\\shadow-of-playstation')
  assert.equal(preview.root.create, true)
  assert.equal(preview.counts.create, 3)

  const applied = await service.importApply(markdown, 'D:\\github\\shadow-of-playstation')
  assert.equal(applied.created, 3)
  assert.equal(applied.groupsCreated, 2)

  const again = await service.importApply(markdown, 'D:\\github\\shadow-of-playstation')
  assert.equal(again.created, 0)
  assert.equal(again.updated, 3)

  const snap = await service.snapshot()
  const t1 = snap.nodes.find((node) => node.externalRef === 'T-01')
  assert.equal(t1.status, 'open')
  assert.ok(t1.body.includes('filter-repo'))
  const t7 = snap.nodes.find((node) => node.externalRef === 'T-07')
  assert.equal(t7.status, 'done')
  const oq = snap.nodes.find((node) => node.externalRef === 'OQ-05')
  assert.ok(oq.notes.some((note) => note.text.includes('cpal')))
})

test('markdown parser keeps sections and task fields', () => {
  const parsed = parseIssuesMarkdown('# T\n\n## A\n\n- [ ] `X-1` **one**：body\n')
  assert.equal(parsed.rootTitle, 'T')
  assert.equal(parsed.groups[0].heading, 'A')
  assert.equal(parsed.groups[0].items[0].externalRef, 'X-1')
  assert.equal(parsed.groups[0].items[0].title, 'one')
  assert.equal(parsed.groups[0].items[0].body, 'body')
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
