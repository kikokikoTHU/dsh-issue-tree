/** Node shape, validation, and the status machine. Pure: no I/O. */

export const STATUSES = ['open', 'doing', 'blocked', 'review', 'done', 'cancelled']

export const LIMITS = {
  title: 200,
  body: 20000,
  note: 4000,
  notes: 200,
  steps: 20,
  step: 200,
  tags: 20,
  tag: 40,
  links: 20,
  externalRef: 40,
  activity: 50,
  blockSummary: 500,
  trashDays: 30,
}

export function nowIso() {
  return new Date().toISOString()
}

/** Normalize a title for duplicate detection: width, case and punctuation folded. */
export function normalizeTitle(title) {
  return String(title)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
}

/** Turn a title into a path segment that stays unique among siblings. */
export function slugify(title) {
  const base = String(title)
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\p{L}\p{N}.-]+/gu, '')
    .replace(/-+/g, '-')
    .replace(/^[.\-]+|[.\-]+$/g, '')
  if (base.length === 0 || base === '.' || base === '..') return 'item'
  return base.slice(0, 60)
}

let counter = 0

/** Stable random id; `suffix` keeps ids distinct inside one millisecond. */
export function makeId(existing) {
  for (;;) {
    counter = (counter + 1) % 46656
    const id = `n_${Date.now().toString(36).slice(-5)}${counter.toString(36).padStart(3, '0')}${Math.random()
      .toString(36)
      .slice(2, 4)}`
    if (existing === undefined || !existing.has(id)) return id
  }
}

export function isAbsolutePath(value) {
  return value.startsWith('/') || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith('\\\\')
}

export function validateLinks(links) {
  if (!Array.isArray(links)) throw invalid('links must be an array')
  if (links.length > LIMITS.links) throw invalid(`at most ${LIMITS.links} links`)
  return links.map((link) => {
    if (link === null || typeof link !== 'object') throw invalid('each link must be an object')
    const kind = link.kind
    const value = String(link.value ?? '').trim()
    if (value.length === 0) throw invalid('link value must not be empty')
    if (kind === 'url') {
      let parsed
      try {
        parsed = new URL(value)
      } catch {
        throw invalid(`link is not a valid URL: ${value}`)
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw invalid('only http(s) URLs are accepted')
      if (parsed.username !== '' || parsed.password !== '') throw invalid('URLs with credentials are rejected')
      return { kind, value }
    }
    if (kind === 'file') {
      if (!isAbsolutePath(value)) throw invalid(`file links must be absolute paths: ${value}`)
      return { kind, value }
    }
    if (kind === 'node') {
      if (!value.startsWith('n_')) throw invalid(`node links need a node id: ${value}`)
      return { kind, value }
    }
    throw invalid(`unknown link kind: ${String(kind)}`)
  })
}

export function validateSteps(steps) {
  if (!Array.isArray(steps)) throw invalid('steps must be an array')
  if (steps.length > LIMITS.steps) throw invalid(`at most ${LIMITS.steps} steps`)
  return steps.map((step) => {
    const text = String(step?.text ?? '').trim()
    if (text.length === 0) throw invalid('step text must not be empty')
    if (text.length > LIMITS.step) throw invalid(`step text is longer than ${LIMITS.step}`)
    return { text, done: step.done === true }
  })
}

export function validateTags(tags) {
  if (!Array.isArray(tags)) throw invalid('tags must be an array')
  if (tags.length > LIMITS.tags) throw invalid(`at most ${LIMITS.tags} tags`)
  const out = []
  for (const raw of tags) {
    const tag = String(raw).trim()
    if (tag.length === 0) continue
    if (tag.length > LIMITS.tag) throw invalid(`tag is longer than ${LIMITS.tag}`)
    if (!out.includes(tag)) out.push(tag)
  }
  return out
}

export function invalid(message, code = 'invalid-input', details) {
  const error = new Error(message)
  error.code = code
  if (details !== undefined) error.details = details
  return error
}

export function createNode(input) {
  const title = String(input.title ?? '').trim()
  if (title.length === 0) throw invalid('title is required')
  if (title.length > LIMITS.title) throw invalid(`title is longer than ${LIMITS.title}`)
  const status = input.status ?? 'open'
  if (!STATUSES.includes(status)) throw invalid(`unknown status: ${String(status)}`, 'invalid-status')
  const at = nowIso()
  return {
    id: input.id,
    parentId: input.parentId ?? null,
    title,
    slug: input.slug,
    body: String(input.body ?? ''),
    status,
    order: input.order ?? 0,
    tags: validateTags(input.tags ?? []),
    priority: input.priority ?? null,
    dueAt: input.dueAt ?? null,
    links: validateLinks(input.links ?? []),
    steps: validateSteps(input.steps ?? []),
    notes: [],
    review: null,
    blockSummary: input.blockSummary ?? null,
    originDir: input.originDir ?? null,
    sessionId: input.sessionId ?? null,
    externalRef: input.externalRef ?? null,
    archived: input.archived === true,
    createdAt: input.createdAt ?? at,
    updatedAt: input.updatedAt ?? at,
    doneAt: status === 'done' ? (input.doneAt ?? at) : null,
    cancelledAt: status === 'cancelled' ? (input.cancelledAt ?? at) : null,
    activity: input.activity ?? [{ at, by: input.by ?? 'human', kind: 'created', detail: '' }],
  }
}

export function validateNode(node) {
  if (node === null || typeof node !== 'object') throw invalid('node must be an object')
  for (const key of ['id', 'title', 'slug', 'status', 'createdAt', 'updatedAt']) {
    if (typeof node[key] !== 'string' || node[key].length === 0) throw invalid(`node.${key} is missing`)
  }
  if (!STATUSES.includes(node.status)) throw invalid(`node.status is invalid: ${String(node.status)}`, 'invalid-status')
  if (node.parentId !== null && typeof node.parentId !== 'string') throw invalid('node.parentId must be a string or null')
  if (typeof node.order !== 'number' || !Number.isFinite(node.order)) throw invalid('node.order must be a finite number')
  if (!Array.isArray(node.tags) || !Array.isArray(node.links) || !Array.isArray(node.steps) || !Array.isArray(node.notes)) {
    throw invalid('node arrays are malformed')
  }
  return node
}

/**
 * Apply one status change to a copy of the node.
 * Agents may reach `doing`, `blocked` and `review`; `done` and `cancelled` are human decisions.
 */
export function applyStatus(node, next, by, options = {}) {
  if (!STATUSES.includes(next)) throw invalid(`unknown status: ${String(next)}`, 'invalid-status')
  const at = options.at ?? nowIso()
  if (next === node.status) return { node, changed: false }
  if (by === 'agent' && (next === 'done' || next === 'cancelled')) {
    throw invalid(
      next === 'done'
        ? 'agents cannot mark a node done; submit it for review instead'
        : 'agents cannot cancel a node',
      'review-required',
    )
  }
  const updated = { ...node, status: next, updatedAt: at }
  if (next === 'done') {
    updated.doneAt = at
    updated.cancelledAt = null
    updated.review = null
  } else if (next === 'cancelled') {
    updated.cancelledAt = at
  } else {
    if (node.status === 'done') updated.doneAt = null
    if (node.status === 'cancelled') updated.cancelledAt = null
    if (next === 'doing' || next === 'open') updated.review = null
  }
  if (next === 'blocked') {
    const summary = String(options.blockSummary ?? '').trim()
    if (summary.length === 0) throw invalid('blocked needs a short summary of what it waits on', 'invalid-input')
    updated.blockSummary = summary.slice(0, LIMITS.blockSummary)
  } else if (node.status === 'blocked') {
    updated.blockSummary = null
  }
  return { node: updated, changed: true, previous: node.status }
}

/** Record one activity entry, keeping only the newest entries. */
export function pushActivity(node, entry) {
  const list = [...(node.activity ?? []), { at: entry.at ?? nowIso(), by: entry.by ?? 'human', kind: entry.kind, detail: entry.detail ?? '' }]
  return list.slice(-LIMITS.activity)
}

export function pushNote(node, note) {
  const list = [...(node.notes ?? []), note].slice(-LIMITS.notes)
  return list
}
