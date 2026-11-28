/** Tree queries and structural edits over a flat node map. Pure: callers own persistence. */

import { invalid, normalizeTitle } from './model.js'

/** Build lookup structures once per read. */
export function buildIndex(nodes) {
  const byId = new Map()
  for (const node of nodes) byId.set(node.id, node)
  const children = new Map()
  for (const node of byId.values()) {
    if (node.parentId !== null && !byId.has(node.parentId)) {
      throw invalid(`node ${node.id} points at a missing parent ${node.parentId}`, 'tree-corrupt')
    }
    const key = node.parentId
    if (!children.has(key)) children.set(key, [])
    children.get(key).push(node)
  }
  for (const list of children.values()) list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  return { byId, children }
}

export function childrenOf(index, parentId) {
  return index.children.get(parentId) ?? []
}

export function rootsOf(index) {
  return childrenOf(index, null)
}

export function ancestorsOf(index, id) {
  const out = []
  let node = index.byId.get(id)
  const seen = new Set()
  while (node !== undefined && node.parentId !== null) {
    if (seen.has(node.parentId)) throw invalid('tree contains a cycle', 'tree-corrupt')
    seen.add(node.parentId)
    const parent = index.byId.get(node.parentId)
    if (parent === undefined) break
    out.unshift(parent)
    node = parent
  }
  return out
}

export function depthOf(index, id) {
  return ancestorsOf(index, id).length
}

export function descendantsOf(index, id) {
  const out = []
  const stack = [...childrenOf(index, id)]
  while (stack.length > 0) {
    const node = stack.pop()
    out.push(node)
    stack.push(...childrenOf(index, node.id))
  }
  return out
}

export function isDescendantOf(index, id, ancestorId) {
  if (id === ancestorId) return false
  return ancestorsOf(index, id).some((node) => node.id === ancestorId)
}

export function selfAndDescendants(index, id) {
  const node = index.byId.get(id)
  if (node === undefined) return []
  return [node, ...descendantsOf(index, id)]
}

export function pathOf(index, id) {
  const node = index.byId.get(id)
  if (node === undefined) return null
  const parts = [...ancestorsOf(index, id).map((n) => n.slug), node.slug]
  return '/' + parts.join('/')
}

/** Leaves under a node (the node itself when it has no children). */
export function leafStats(index, id) {
  const node = index.byId.get(id)
  if (node === undefined) return { total: 0, done: 0, cancelled: 0, open: 0 }
  const kids = childrenOf(index, id)
  if (kids.length === 0) {
    return {
      total: 1,
      done: node.status === 'done' ? 1 : 0,
      cancelled: node.status === 'cancelled' ? 1 : 0,
      open: node.status === 'open' || node.status === 'doing' || node.status === 'blocked' || node.status === 'review' ? 1 : 0,
    }
  }
  let total = 0
  let done = 0
  let cancelled = 0
  let open = 0
  for (const child of kids) {
    const stats = leafStats(index, child.id)
    total += stats.total
    done += stats.done
    cancelled += stats.cancelled
    open += stats.open
  }
  return { total, done, cancelled, open }
}

/** Whether a subtree still has work below this node that is not done or cancelled. */
export function hasOpenWork(index, id) {
  return descendantsOf(index, id).some(
    (node) => node.status === 'open' || node.status === 'doing' || node.status === 'blocked' || node.status === 'review',
  )
}

export function openDescendants(index, id) {
  return selfAndDescendants(index, id).filter(
    (node) => node.id !== id && (node.status === 'open' || node.status === 'doing' || node.status === 'blocked' || node.status === 'review'),
  )
}

/** Unique slug among siblings; `excludeId` lets a rename keep its own slug. */
export function uniqueSlug(index, parentId, base, excludeId) {
  const taken = new Set(
    childrenOf(index, parentId)
      .filter((node) => node.id !== excludeId)
      .map((node) => node.slug),
  )
  if (!taken.has(base)) return base
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base}-${i}`
    if (!taken.has(candidate)) return candidate
  }
  return `${base}-${Date.now().toString(36)}`
}

/**
 * Resolve an id, an absolute or trailing path, or an external ref.
 * Returns `{ node }` or `{ error }` with candidates for ambiguity.
 */
export function resolveRef(index, rawRef) {
  const ref = String(rawRef ?? '').trim()
  if (ref.length === 0) return { error: 'empty reference' }
  if (index.byId.has(ref)) return { node: index.byId.get(ref) }

  const byExternal = [...index.byId.values()].filter((node) => node.externalRef === ref)
  if (byExternal.length === 1) return { node: byExternal[0] }
  if (byExternal.length > 1) return { error: `external ref ${ref} is ambiguous`, candidates: byExternal }

  let path = ref.replace(/^\/+/, '').replace(/\/+$/, '')
  if (path.length === 0) return { error: 'empty path' }
  const segments = path.split('/').filter(Boolean).map((part) => part.toLowerCase())
  let level = rootsOf(index)
  let current = null
  for (let i = 0; i < segments.length; i++) {
    const matches = level.filter((node) => node.slug.toLowerCase() === segments[i])
    if (matches.length === 0) {
      return { error: `no node at path /${segments.slice(0, i + 1).join('/')}`, candidates: level.slice(0, 5) }
    }
    if (matches.length > 1) return { error: `path segment ${segments[i]} is ambiguous`, candidates: matches }
    current = matches[0]
    level = childrenOf(index, current.id)
  }
  return { node: current }
}

/** Direct children that duplicate a normalized title. */
export function findDuplicate(index, parentId, title) {
  const target = normalizeTitle(title)
  return childrenOf(index, parentId).find((node) => normalizeTitle(node.title) === target) ?? null
}

/** Flatten a subtree into display rows, optionally filtered, bounded by `limit`. */
export function outlineRows(index, options = {}) {
  const { rootId = null, depth = 1, statuses = null, query = '', limit = 200 } = options
  const rows = []
  let truncated = false
  const needle = query.trim().toLowerCase()
  const matches = (node) => {
    if (statuses !== null && !statuses.includes(node.status)) return false
    if (needle.length === 0) return true
    if (node.title.toLowerCase().includes(needle)) return true
    if ((node.body ?? '').toLowerCase().includes(needle)) return true
    if ((node.externalRef ?? '').toLowerCase().includes(needle)) return true
    return node.tags.some((tag) => tag.toLowerCase().includes(needle))
  }
  const walk = (nodes, level) => {
    for (const node of nodes) {
      if (rows.length >= limit) {
        truncated = true
        return
      }
      const kids = childrenOf(index, node.id)
      const stats = leafStats(index, node.id)
      if (matches(node)) {
        rows.push({
          id: node.id,
          path: pathOf(index, node.id),
          title: node.title,
          status: node.status,
          depth: level,
          total: stats.total,
          done: stats.done,
          review: node.status === 'review',
          dueAt: node.dueAt,
          tags: node.tags,
          priority: node.priority,
          externalRef: node.externalRef,
          childCount: kids.length,
        })
      }
      if (level < depth || needle.length > 0) walk(kids, level + 1)
    }
  }
  if (rootId === null) walk(rootsOf(index), 0)
  else {
    const node = index.byId.get(rootId)
    if (node !== undefined) walk([node], 0)
  }
  return { rows, truncated }
}

/** Every open leaf across the tree, for the flat "today" view. */
export function openLeaves(index) {
  const out = []
  for (const node of index.byId.values()) {
    const isLeaf = childrenOf(index, node.id).length === 0
    if (!isLeaf || node.archived) continue
    if (node.status !== 'open' && node.status !== 'doing' && node.status !== 'blocked' && node.status !== 'review') continue
    out.push(node)
  }
  return out
}
