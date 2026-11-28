/** Durable JSON store: one file, atomic writes, a cross-process lock, and a backup on migration. */

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { invalid, nowIso, validateNode } from './model.js'

export const SCHEMA_VERSION = 5

export function defaultStorePath() {
  const home = process.env.DSH_HOME && process.env.DSH_HOME.length > 0 ? process.env.DSH_HOME : path.join(os.homedir(), '.dsh')
  return path.join(home, 'issue-tree', 'tree.json')
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function readDoc(file) {
  let text
  try {
    text = await fs.readFile(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  let doc
  try {
    doc = JSON.parse(text)
  } catch {
    const backup = await fs.readFile(`${file}.bak`, 'utf8').catch(() => null)
    if (backup === null) throw invalid(`store is not valid JSON and no backup exists: ${file}`, 'store-corrupt')
    doc = JSON.parse(backup)
  }
  return normalizeDoc(doc)
}

function normalizeDoc(doc) {
  if (doc === null || typeof doc !== 'object') throw invalid('store document must be an object', 'store-corrupt')
  if (![1, 2, 3, 4, SCHEMA_VERSION].includes(doc.schema)) {
    throw invalid(`unsupported store schema ${String(doc.schema)}; expected ${SCHEMA_VERSION}`, 'store-corrupt')
  }
  if (!Array.isArray(doc.nodes)) throw invalid('store.nodes must be an array', 'store-corrupt')
  // Older documents may carry doing/blocked/review/cancelled; collapse them to the two states.
  const legacyStatus = { doing: 'open', blocked: 'open', review: 'open', cancelled: 'done' }
  for (const node of doc.nodes) {
    if (node.status !== 'open' && node.status !== 'done') node.status = legacyStatus[node.status] ?? 'open'
    // Priority used to have four levels; P3 collapses into P2.
    if (node.priority === 'P3') node.priority = 'P2'
  }
  // Kind arrived with the add menus: before it, a node with children was a group.
  const parentIds = new Set(doc.nodes.filter((node) => node.parentId !== null).map((node) => node.parentId))
  for (const node of doc.nodes) {
    if (node.kind !== 'group' && node.kind !== 'leaf') node.kind = parentIds.has(node.id) ? 'group' : 'leaf'
    // Fields from retired states and priority levels are not part of the node anymore.
    delete node.review
    delete node.blockSummary
    delete node.cancelledAt
  }
  // A group whose leaves are all done is done; keep the stored status in step with the rollup.
  const childrenByParent = new Map()
  for (const node of doc.nodes) {
    if (node.parentId === null) continue
    const siblings = childrenByParent.get(node.parentId) ?? []
    siblings.push(node)
    childrenByParent.set(node.parentId, siblings)
  }
  const subtreeDone = (id) => {
    const children = childrenByParent.get(id) ?? []
    if (children.length === 0) return undefined
    return children.every((child) => {
      const nested = subtreeDone(child.id)
      return nested === undefined ? child.status === 'done' : nested
    })
  }
  for (const node of doc.nodes) {
    const allDone = subtreeDone(node.id)
    if (allDone === undefined) continue
    if (allDone && node.status !== 'done') {
      node.status = 'done'
      node.doneAt = node.doneAt ?? nowIso()
    } else if (!allDone && node.status === 'done') {
      node.status = 'open'
      node.doneAt = null
    }
  }
  for (const node of doc.nodes) validateNode(node)
  // Schema 1 kept a trash and schema 2 an undo journal; neither exists now.
  return { schema: SCHEMA_VERSION, nodes: doc.nodes, updatedAt: doc.updatedAt ?? nowIso() }
}

export function emptyDoc() {
  return { schema: SCHEMA_VERSION, nodes: [], updatedAt: nowIso() }
}

async function writeAtomic(file, doc) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now().toString(36)}`
  const text = JSON.stringify(doc, null, 2)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(tmp, text, 'utf8')
  const existing = await fs.stat(file).catch(() => null)
  if (existing !== null) await fs.copyFile(file, `${file}.bak`).catch(() => {})
  await fs.rename(tmp, file)
}

async function acquireLock(lockPath, timeoutMs = 5000) {
  const started = Date.now()
  for (;;) {
    try {
      const handle = await fs.open(lockPath, 'wx')
      await handle.writeFile(JSON.stringify({ pid: process.pid, at: Date.now() }), 'utf8')
      return async () => {
        await handle.close().catch(() => {})
        await fs.unlink(lockPath).catch(() => {})
      }
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      const stat = await fs.stat(lockPath).catch(() => null)
      if (stat !== null && Date.now() - stat.mtimeMs > 15000) {
        await fs.unlink(lockPath).catch(() => {})
        continue
      }
      if (Date.now() - started > timeoutMs) throw invalid('the issue tree store is busy with another writer', 'store-busy')
      await sleep(25 + Math.floor(Math.random() * 50))
    }
  }
}

export class Store {
  constructor(file = defaultStorePath()) {
    this.file = file
    this.chain = Promise.resolve()
  }

  /** Read the current document (no lock): used by queries and health checks. */
  async read() {
    return (await readDoc(this.file)) ?? emptyDoc()
  }

  /**
   * Serialize one read-modify-write against the file. `work(doc)` mutates the
   * document and returns a result; the document is written only when it changed.
   */
  mutate(work) {
    const run = async () => {
      // The lock lives next to the file, so the directory must exist before `wx` can create it.
      await fs.mkdir(path.dirname(this.file), { recursive: true })
      const release = await acquireLock(`${this.file}.lock`)
      try {
        const doc = (await readDoc(this.file)) ?? emptyDoc()
        const result = await work(doc)
        doc.updatedAt = nowIso()
        await writeAtomic(this.file, doc)
        return result
      } finally {
        await release()
      }
    }
    const next = this.chain.then(run, run)
    this.chain = next.catch(() => {})
    return next
  }

  async health() {
    const doc = await this.read()
    const stat = await fs.stat(this.file).catch(() => null)
    return {
      file: this.file,
      nodes: doc.nodes.length,
      bytes: stat?.size ?? 0,
      updatedAt: doc.updatedAt,
    }
  }
}
