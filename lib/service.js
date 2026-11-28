/** All reads and writes over the tree; the HTTP layer, the tools and the panel share it. */

import fs from 'node:fs/promises'
import path from 'node:path'
import { Store, defaultStorePath } from './store.js'
import {
  LIMITS,
  STATUSES,
  applyStatus,
  createNode,
  invalid,
  makeId,
  normalizeTitle,
  nowIso,
  pushActivity,
  pushNote,
  slugify,
  validateLinks,
  validateSteps,
  validateTags,
} from './model.js'
import {
  ancestorsOf,
  buildIndex,
  childrenOf,
  descendantsOf,
  findDuplicate,
  hasOpenWork,
  leafStats,
  openDescendants,
  openLeaves,
  outlineRows,
  pathOf,
  resolveRef,
  rootsOf,
  selfAndDescendants,
  uniqueSlug,
} from './tree.js'
import { exportMarkdown, parseIssuesMarkdown } from './markdown.js'

const PRIORITIES = ['P0', 'P1', 'P2', 'P3']

export class IssueTreeService {
  constructor(options = {}) {
    this.store = new Store(options.storePath ?? defaultStorePath())
    this.lastMirrorError = null
    this.config = {
      trashRetentionDays: LIMITS.trashDays,
      maxDepth: 0,
      toolGroups: 'all',
      guidance: true,
      mirrorPath: '',
      ...options.config,
    }
  }

  /** Run one mutation, then refresh the optional Markdown mirror. */
  async #write(work) {
    const result = await this.store.mutate(work)
    await this.#mirror()
    return result
  }

  async #mirror() {
    const target = typeof this.config.mirrorPath === 'string' ? this.config.mirrorPath.trim() : ''
    if (target.length === 0) return
    try {
      const markdown = await this.exportMarkdown()
      await fs.mkdir(path.dirname(target), { recursive: true })
      const tmp = `${target}.tmp-${process.pid}`
      await fs.writeFile(tmp, markdown, 'utf8')
      await fs.rename(tmp, target)
      this.lastMirrorError = null
    } catch (error) {
      this.lastMirrorError = error.message
    }
  }

  #index(doc) {
    return buildIndex(doc.nodes)
  }

  #node(index, ref) {
    const found = resolveRef(index, ref)
    if (found.node !== undefined) return found.node
    const candidates = (found.candidates ?? []).slice(0, 5).map((node) => ({ id: node.id, path: pathOf(index, node.id), title: node.title }))
    throw invalid(found.error ?? `no node matches ${String(ref)}`, 'node-not-found', { ref, candidates })
  }

  #requireParent(index, parentRef) {
    if (parentRef === null || parentRef === undefined || parentRef === '') return null
    return this.#node(index, parentRef)
  }

  #depthOf(index, id) {
    return ancestorsOf(index, id).length
  }

  #touch(node, entry) {
    node.updatedAt = nowIso()
    node.activity = pushActivity(node, entry)
  }

  async snapshot() {
    const doc = await this.store.read()
    const index = this.#index(doc)
    const stats = { open: 0, doing: 0, blocked: 0, review: 0, done: 0, cancelled: 0, total: doc.nodes.length }
    for (const node of doc.nodes) stats[node.status] = (stats[node.status] ?? 0) + 1
    const trash = doc.trash.map((entry) => ({
      id: entry.id,
      deletedAt: entry.deletedAt,
      count: entry.nodes.length,
      title: entry.nodes[0]?.title ?? '',
      rootId: entry.rootId,
    }))
    return {
      nodes: doc.nodes,
      trash,
      roots: rootsOf(index).map((node) => node.id),
      stats,
      updatedAt: doc.updatedAt,
    }
  }

  async query(options = {}) {
    const doc = await this.store.read()
    const index = this.#index(doc)
    if (options.flat === true) {
      const leaves = openLeaves(index)
      return {
        rows: leaves.map((node) => ({
          id: node.id,
          path: pathOf(index, node.id),
          title: node.title,
          status: node.status,
          priority: node.priority,
          dueAt: node.dueAt,
          tags: node.tags,
          externalRef: node.externalRef,
        })),
        truncated: false,
      }
    }
    const root = options.root ? this.#node(index, options.root) : null
    const statuses = Array.isArray(options.statuses) && options.statuses.length > 0 ? options.statuses : null
    const result = outlineRows(index, {
      rootId: root?.id ?? null,
      depth: Math.max(1, Math.min(4, Number(options.depth ?? 1))),
      statuses,
      query: String(options.query ?? ''),
      limit: Math.max(1, Math.min(500, Number(options.limit ?? 120))),
    })
    return { ...result, root: root === null ? null : pathOf(index, root.id) }
  }

  async get(ref, include = {}) {
    const doc = await this.store.read()
    const index = this.#index(doc)
    const node = this.#node(index, ref)
    const children = childrenOf(index, node.id).map((child) => ({
      id: child.id,
      path: pathOf(index, child.id),
      title: child.title,
      status: child.status,
      childCount: childrenOf(index, child.id).length,
    }))
    return {
      node: {
        ...node,
        notes: include.notes === false ? node.notes.slice(-5) : node.notes,
        activity: include.activity === false ? [] : node.activity,
      },
      path: pathOf(index, node.id),
      ancestors: ancestorsOf(index, node.id).map((item) => ({ id: item.id, title: item.title, path: pathOf(index, item.id) })),
      children,
      stats: leafStats(index, node.id),
    }
  }

  async add(input, by = 'human') {
    return this.#write((doc) => {
      const index = this.#index(doc)
      let parent = null
      if (input.parent !== null && input.parent !== undefined && input.parent !== '') {
        parent = this.#node(index, input.parent)
      }
      const parentId = parent === null ? null : parent.id
      if (parent !== null && this.config.maxDepth > 0 && this.#depthOf(index, parent.id) + 1 >= this.config.maxDepth) {
        throw invalid(`depth limit ${this.config.maxDepth} reached`, 'depth-limit')
      }
      const duplicate = parentId === null ? null : findDuplicate(index, parentId, String(input.title ?? ''))
      const siblings = childrenOf(index, parentId)
      const lastOrder = siblings.length > 0 ? siblings[siblings.length - 1].order : 0
      const node = createNode({
        id: makeId(new Set(index.byId.keys())),
        parentId,
        title: input.title,
        slug: uniqueSlug(index, parentId, slugify(input.title ?? 'item')),
        body: input.body ?? '',
        status: input.status ?? 'open',
        order: lastOrder + 1,
        tags: input.tags ?? [],
        priority: normalizePriority(input.priority),
        dueAt: normalizeDue(input.dueAt),
        links: input.links ?? [],
        steps: input.steps ?? [],
        originDir: input.originDir ?? (parentId === null ? null : null),
        externalRef: normalizeExternalRef(input.externalRef),
        by,
      })
      if (node.externalRef !== null) {
        const clash = doc.nodes.find((other) => other.externalRef === node.externalRef)
        if (clash !== undefined) throw invalid(`external ref ${node.externalRef} is already used by ${clash.title}`, 'conflict')
      }
      doc.nodes.push(node)
      const after = this.#index(doc)
      return { id: node.id, path: pathOf(after, node.id), duplicateOf: duplicate === null ? null : { id: duplicate.id, title: duplicate.title } }
    })
  }

  async update(ref, patch, options = {}) {
    const by = options.by ?? 'human'
    return this.#write((doc) => {
      const index = this.#index(doc)
      const node = this.#node(index, ref)
      if (options.ifUpdatedAt !== undefined && options.ifUpdatedAt !== null && node.updatedAt !== options.ifUpdatedAt) {
        throw invalid('this node changed since you read it', 'conflict', { node })
      }
      const changed = []
      if (patch.title !== undefined) {
        const title = String(patch.title).trim()
        if (title.length === 0) throw invalid('title must not be empty')
        if (title.length > LIMITS.title) throw invalid(`title is longer than ${LIMITS.title}`)
        if (title !== node.title) {
          node.title = title
          changed.push('title')
        }
      }
      if (patch.body !== undefined) {
        const body = String(patch.body)
        if (body.length > LIMITS.body) throw invalid(`body is longer than ${LIMITS.body}`)
        if (body !== node.body) {
          node.body = body
          changed.push('body')
        }
      }
      if (patch.tags !== undefined) node.tags = validateTags(patch.tags)
      if (patch.links !== undefined) node.links = validateLinks(patch.links)
      if (patch.steps !== undefined) node.steps = validateSteps(patch.steps)
      if (patch.priority !== undefined) node.priority = normalizePriority(patch.priority)
      if (patch.dueAt !== undefined) node.dueAt = normalizeDue(patch.dueAt)
      if (patch.blockSummary !== undefined) node.blockSummary = patch.blockSummary === null ? null : String(patch.blockSummary).slice(0, LIMITS.blockSummary)
      if (patch.archived !== undefined) node.archived = patch.archived === true
      if (patch.sessionId !== undefined) node.sessionId = patch.sessionId === null ? null : String(patch.sessionId)
      if (patch.originDir !== undefined) node.originDir = patch.originDir === null ? null : String(patch.originDir)
      if (patch.externalRef !== undefined) {
        const next = normalizeExternalRef(patch.externalRef)
        if (next !== null) {
          const clash = doc.nodes.find((other) => other.id !== node.id && other.externalRef === next)
          if (clash !== undefined) throw invalid(`external ref ${next} is already used by ${clash.title}`, 'conflict')
        }
        node.externalRef = next
      }
      let suggestion = null
      if (patch.status !== undefined && patch.status !== node.status) {
        const outcome = this.#changeStatus(doc, index, node, patch.status, {
          by,
          summary: patch.summary,
          blockSummary: patch.blockSummary,
        })
        suggestion = outcome.suggestion ?? null
      }
      if (changed.length > 0) this.#touch(node, { by, kind: 'updated', detail: changed.join(', ') })
      else node.updatedAt = nowIso()
      const after = this.#index(doc)
      return { node: publicNode(node), path: pathOf(after, node.id), suggestion }
    })
  }

  #changeStatus(doc, index, node, next, { by, summary, blockSummary }) {
    if (!STATUSES.includes(next)) throw invalid(`unknown status: ${String(next)}`, 'invalid-status')
    if (next === 'done' && node.status !== 'done' && hasOpenWork(index, node.id)) {
      const open = openDescendants(index, node.id).slice(0, 5).map((child) => ({ id: child.id, path: pathOf(index, child.id), status: child.status }))
      throw invalid('this node still has open descendants', 'has-open-children', {
        openCount: openDescendants(index, node.id).length,
        openChildren: open,
      })
    }
    if (next === 'review') {
      const open = openDescendants(index, node.id)
      if (open.length > 0) {
        throw invalid('cannot submit a node whose descendants are still open', 'has-open-children', {
          openCount: open.length,
          openChildren: open.slice(0, 5).map((child) => ({ id: child.id, path: pathOf(index, child.id) })),
        })
      }
      const outcome = applyStatus(node, 'review', by, { blockSummary })
      node.status = 'review'
      node.updatedAt = nowIso()
      node.review = { pending: true, by, summary: String(summary ?? '').slice(0, 2000), at: nowIso() }
      node.activity = pushActivity(node, { by, kind: 'review-requested', detail: String(summary ?? '').slice(0, 200) })
      return { suggestion: null }
    }
    const previous = node.status
    const outcome = applyStatus(node, next, by, { blockSummary })
    Object.assign(node, outcome.node)
    this.#touch(node, { by, kind: 'status', detail: `${previous} -> ${next}` })
    let suggestion = null
    if (next === 'done' || next === 'cancelled') {
      const parent = node.parentId === null ? null : doc.nodes.find((candidate) => candidate.id === node.parentId)
      if (parent !== undefined && parent !== null && !hasOpenWork(index, parent.id)) {
        suggestion = { closeParent: { id: parent.id, path: pathOf(index, parent.id), title: parent.title } }
      }
    }
    return { suggestion }
  }

  async done(ref, options = {}) {
    const by = options.by ?? 'agent'
    return this.update(ref, { status: by === 'human' ? 'done' : 'review', summary: options.summary, blockSummary: options.blockSummary }, { by })
  }

  async review(ref, decision, options = {}) {
    const by = options.by ?? 'human'
    return this.#write((doc) => {
      const index = this.#index(doc)
      const node = this.#node(index, ref)
      if (node.status !== 'review') throw invalid('this node is not waiting for review', 'invalid-status')
      if (decision === 'confirm') {
        const outcome = applyStatus(node, 'done', by)
        Object.assign(node, outcome.node)
        node.review = null
        this.#touch(node, { by, kind: 'confirmed', detail: node.review?.summary ?? '' })
        const parent = node.parentId === null ? null : doc.nodes.find((candidate) => candidate.id === node.parentId)
        const suggestion =
          parent !== undefined && parent !== null && !hasOpenWork(index, parent.id)
            ? { closeParent: { id: parent.id, path: pathOf(index, parent.id), title: parent.title } }
            : null
        const after = this.#index(doc)
        return { node: publicNode(node), path: pathOf(after, node.id), suggestion }
      }
      if (decision === 'reject') {
        const outcome = applyStatus(node, 'doing', by)
        Object.assign(node, outcome.node)
        node.review = null
        this.#touch(node, { by, kind: 'reopened', detail: 'review rejected' })
        const after = this.#index(doc)
        return { node: publicNode(node), path: pathOf(after, node.id), suggestion: null }
      }
      throw invalid('decision must be confirm or reject', 'invalid-input')
    })
  }

  async note(ref, text, by = 'agent') {
    const body = String(text ?? '').trim()
    if (body.length === 0) throw invalid('note text must not be empty')
    if (body.length > LIMITS.note) throw invalid(`note is longer than ${LIMITS.note}`)
    return this.#write((doc) => {
      const index = this.#index(doc)
      const node = this.#node(index, ref)
      node.notes = pushNote(node, { at: nowIso(), by, text: body })
      this.#touch(node, { by, kind: 'note', detail: body.slice(0, 120) })
      return { id: node.id, notes: node.notes.length }
    })
  }

  async move(ref, parentRef, position = 'last', options = {}) {
    const by = options.by ?? 'human'
    return this.#write((doc) => {
      const index = this.#index(doc)
      const node = this.#node(index, ref)
      const parent = this.#requireParent(index, parentRef)
      if (parent !== null && (parent.id === node.id || isDescendant(index, parent.id, node.id))) {
        throw invalid('a node cannot move inside itself or its descendants', 'cycle')
      }
      if (parent !== null && this.config.maxDepth > 0 && this.#depthOf(index, parent.id) + 1 >= this.config.maxDepth) {
        throw invalid(`depth limit ${this.config.maxDepth} reached`, 'depth-limit')
      }
      const parentId = parent === null ? null : parent.id
      const siblings = childrenOf(index, parentId).filter((candidate) => candidate.id !== node.id)
      let order
      if (typeof position === 'object' && position !== null) {
        if (position.before !== undefined) {
          const target = this.#node(index, position.before)
          const at = siblings.findIndex((candidate) => candidate.id === target.id)
          if (at === -1) throw invalid('the before node is not a sibling of the target parent', 'invalid-input')
          order = between(siblings[at - 1]?.order ?? null, target.order)
        } else if (position.after !== undefined) {
          const target = this.#node(index, position.after)
          const at = siblings.findIndex((candidate) => candidate.id === target.id)
          if (at === -1) throw invalid('the after node is not a sibling of the target parent', 'invalid-input')
          order = between(target.order, siblings[at + 1]?.order ?? null)
        } else if (position.index !== undefined) {
          const at = Math.max(0, Math.min(siblings.length, Number(position.index)))
          order = between(siblings[at - 1]?.order ?? null, siblings[at]?.order ?? null)
        }
      }
      if (order === undefined) {
        order = position === 'first' ? between(null, siblings[0]?.order ?? null) : between(siblings[siblings.length - 1]?.order ?? null, null)
      }
      const from = pathOf(index, node.id)
      node.parentId = parentId
      node.order = order
      this.#touch(node, { by, kind: 'moved', detail: `from ${from}` })
      renumberIfNeeded(doc, parentId)
      const after = this.#index(doc)
      return {
        node: publicNode(node),
        path: pathOf(after, node.id),
        descendants: descendantsOf(after, node.id).map((child) => ({ id: child.id, path: pathOf(after, child.id) })),
      }
    })
  }

  async remove(ref, options = {}) {
    const by = options.by ?? 'human'
    return this.#write((doc) => {
      const index = this.#index(doc)
      const node = this.#node(index, ref)
      const subtree = selfAndDescendants(index, node.id)
      const ids = new Set(subtree.map((item) => item.id))
      if (options.keepChildren === true) {
        const parentId = node.parentId
        const siblings = childrenOf(index, parentId).filter((candidate) => candidate.id !== node.id)
        let order = siblings.length > 0 ? siblings[siblings.length - 1].order : 0
        for (const child of childrenOf(index, node.id)) {
          order += 1
          child.parentId = parentId
          child.order = order
          this.#touch(child, { by, kind: 'promoted', detail: `parent ${node.title} removed` })
        }
        doc.nodes = doc.nodes.filter((candidate) => candidate.id !== node.id)
        return { removed: 1, trashId: null, promoted: childrenOf(index, node.id).length }
      }
      const trashId = `t_${node.id.slice(2)}`
      doc.trash.push({ id: trashId, deletedAt: nowIso(), by, rootId: node.id, nodes: subtree })
      doc.nodes = doc.nodes.filter((candidate) => !ids.has(candidate.id))
      pruneTrash(doc, this.config.trashRetentionDays)
      return { removed: subtree.length, trashId, promoted: 0 }
    })
  }

  async restore(trashId) {
    return this.#write((doc) => {
      const at = doc.trash.findIndex((entry) => entry.id === trashId)
      if (at === -1) throw invalid('that trash entry no longer exists', 'trash-expired')
      const entry = doc.trash[at]
      const ids = new Set(doc.nodes.map((node) => node.id))
      const restored = []
      for (const node of entry.nodes) {
        if (ids.has(node.id)) continue
        const copy = { ...node }
        if (copy.parentId !== null && !doc.nodes.some((candidate) => candidate.id === copy.parentId) && copy.id !== entry.rootId) {
          copy.parentId = entry.nodes.some((candidate) => candidate.id === copy.parentId) ? copy.parentId : null
        }
        this.#touch(copy, { by: 'human', kind: 'restored', detail: '' })
        doc.nodes.push(copy)
        ids.add(copy.id)
        restored.push(copy.id)
      }
      if (entry.nodes[0] !== undefined && !doc.nodes.some((node) => node.id === entry.rootId)) {
        const root = { ...entry.nodes[0], parentId: null, activity: pushActivity(entry.nodes[0], { by: 'human', kind: 'restored', detail: 'parent gone, placed at root' }) }
        doc.nodes.push(root)
        restored.push(root.id)
      }
      doc.trash.splice(at, 1)
      return { restored: restored.length, ids: restored }
    })
  }

  async exportMarkdown(title = 'Issues') {
    const doc = await this.store.read()
    return exportMarkdown(this.#index(doc), title)
  }

  async importPreview(markdown, originDir = null) {
    const parsed = parseIssuesMarkdown(markdown, 'Imported')
    const doc = await this.store.read()
    const index = this.#index(doc)
    const root = rootsOf(index).find((node) => normalizeTitle(node.title) === normalizeTitle(parsed.rootTitle)) ?? null
    const groups = []
    const skipped = []
    for (const group of parsed.groups) {
      if (/已定但不在上表|settled architecture/i.test(group.heading)) {
        skipped.push({ heading: group.heading, reason: 'settled decisions belong in docs/architecture.md, not in the todo tree' })
        continue
      }
      const existingGroup = root === null ? null : childrenOf(index, root.id).find((node) => normalizeTitle(node.title) === normalizeTitle(group.heading)) ?? null
      const items = group.items.map((item) => {
        const byRef = item.externalRef !== null ? doc.nodes.find((node) => node.externalRef === item.externalRef) : undefined
        if (byRef !== undefined) return { action: 'update', title: item.title, externalRef: item.externalRef, id: byRef.id }
        const parentId = existingGroup === null ? null : existingGroup.id
        const duplicate = parentId === null ? null : findDuplicate(index, parentId, item.title)
        if (duplicate !== null) return { action: 'merge', title: item.title, externalRef: item.externalRef, id: duplicate.id }
        return { action: 'create', title: item.title, externalRef: item.externalRef }
      })
      groups.push({
        heading: group.heading,
        create: existingGroup === null,
        existingId: existingGroup?.id ?? null,
        items,
      })
    }
    return {
      root: { title: parsed.rootTitle, create: root === null, existingId: root?.id ?? null },
      originDir,
      groups,
      skipped,
      counts: {
        create: groups.reduce((sum, group) => sum + group.items.filter((item) => item.action === 'create').length, 0),
        update: groups.reduce((sum, group) => sum + group.items.filter((item) => item.action === 'update').length, 0),
        merge: groups.reduce((sum, group) => sum + group.items.filter((item) => item.action === 'merge').length, 0),
      },
    }
  }

  async importApply(markdown, originDir = null, by = 'human') {
    const parsed = parseIssuesMarkdown(markdown, 'Imported')
    const result = await this.#write((doc) => {
      let index = this.#index(doc)
      let root = rootsOf(index).find((node) => normalizeTitle(node.title) === normalizeTitle(parsed.rootTitle)) ?? null
      let createdRoot = false
      if (root === null) {
        root = createNode({
          id: makeId(new Set(doc.nodes.map((node) => node.id))),
          parentId: null,
          title: parsed.rootTitle,
          slug: uniqueSlug(index, null, slugify(parsed.rootTitle)),
          order: (rootsOf(index).at(-1)?.order ?? 0) + 1,
          originDir,
          by,
        })
        doc.nodes.push(root)
        index = this.#index(doc)
        createdRoot = true
      }
      const counts = { groupsCreated: 0, created: 0, updated: 0, merged: 0, notes: 0 }
      for (const group of parsed.groups) {
        if (/已定但不在上表|settled architecture/i.test(group.heading)) continue
        let groupNode = childrenOf(index, root.id).find((node) => normalizeTitle(node.title) === normalizeTitle(group.heading)) ?? null
        if (groupNode === null) {
          groupNode = createNode({
            id: makeId(new Set(doc.nodes.map((node) => node.id))),
            parentId: root.id,
            title: group.heading,
            slug: uniqueSlug(index, root.id, slugify(group.heading)),
            order: (childrenOf(index, root.id).at(-1)?.order ?? 0) + 1,
            by,
          })
          doc.nodes.push(groupNode)
          index = this.#index(doc)
          counts.groupsCreated += 1
        }
        for (const item of group.items) {
          const byRef = item.externalRef !== null ? doc.nodes.find((node) => node.externalRef === item.externalRef) : undefined
          if (byRef !== undefined) {
            byRef.title = item.title
            byRef.body = item.body
            byRef.externalRef = item.externalRef
            if (item.status === 'done' && byRef.status !== 'done') {
              Object.assign(byRef, applyStatus(byRef, 'done', 'human').node)
            } else if (item.status !== 'done' && byRef.status === 'done') {
              Object.assign(byRef, applyStatus(byRef, 'open', 'human').node)
            }
            if (item.note !== null) byRef.notes = pushNote(byRef, { at: nowIso(), by, text: item.note })
            this.#touch(byRef, { by, kind: 'imported', detail: 'updated from markdown' })
            counts.updated += 1
            continue
          }
          const duplicate = findDuplicate(index, groupNode.id, item.title)
          if (duplicate !== null) {
            if (item.status === 'done' && duplicate.status !== 'done') {
              Object.assign(duplicate, applyStatus(duplicate, 'done', 'human').node)
            }
            if (item.externalRef !== null && duplicate.externalRef === null) duplicate.externalRef = item.externalRef
            if (item.note !== null) duplicate.notes = pushNote(duplicate, { at: nowIso(), by, text: item.note })
            counts.merged += 1
            continue
          }
          const node = createNode({
            id: makeId(new Set(doc.nodes.map((candidate) => candidate.id))),
            parentId: groupNode.id,
            title: item.title,
            slug: uniqueSlug(index, groupNode.id, slugify(item.title)),
            body: item.body,
            status: item.status,
            order: (childrenOf(index, groupNode.id).at(-1)?.order ?? 0) + 1,
            externalRef: item.externalRef,
            by,
          })
          if (item.note !== null) node.notes = pushNote(node, { at: nowIso(), by, text: item.note })
          doc.nodes.push(node)
          index = this.#index(doc)
          counts.created += 1
        }
      }
      return { ...counts, root: pathOf(index, root.id), createdRoot }
    })
    return result
  }

  async health() {
    const base = await this.store.health()
    const doc = await this.store.read()
    const index = this.#index(doc)
    return {
      ...base,
      roots: rootsOf(index).length,
      storePath: this.store.file,
      mirrorPath: typeof this.config.mirrorPath === 'string' && this.config.mirrorPath.length > 0 ? this.config.mirrorPath : null,
      mirrorError: this.lastMirrorError,
    }
  }
}

function normalizePriority(value) {
  if (value === null || value === undefined || value === '') return null
  const text = String(value).toUpperCase()
  if (!PRIORITIES.includes(text)) throw invalid(`priority must be one of ${PRIORITIES.join(', ')}`, 'invalid-input')
  return text
}

function normalizeDue(value) {
  if (value === null || value === undefined || value === '') return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw invalid(`dueAt is not a valid date: ${String(value)}`, 'invalid-input')
  return date.toISOString()
}

function normalizeExternalRef(value) {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (text.length === 0) return null
  if (text.length > LIMITS.externalRef) throw invalid(`external ref is longer than ${LIMITS.externalRef}`)
  return text
}

function publicNode(node) {
  return {
    id: node.id,
    parentId: node.parentId,
    title: node.title,
    slug: node.slug,
    status: node.status,
    path: null,
    priority: node.priority,
    dueAt: node.dueAt,
    tags: node.tags,
    review: node.review,
    updatedAt: node.updatedAt,
  }
}

function between(prev, next) {
  if (prev === null && next === null) return 1
  if (prev === null) return next - 1
  if (next === null) return prev + 1
  const mid = (prev + next) / 2
  if (!(prev < mid && mid < next)) throw invalid('sibling order is exhausted; renumbering is needed', 'invalid-order')
  return mid
}

function isDescendant(index, id, ancestorId) {
  let node = index.byId.get(id)
  while (node !== undefined && node.parentId !== null) {
    if (node.parentId === ancestorId) return true
    node = index.byId.get(node.parentId)
  }
  return false
}

function renumberIfNeeded(doc, parentId) {
  const siblings = doc.nodes.filter((node) => node.parentId === parentId).sort((a, b) => a.order - b.order)
  let needs = false
  for (let i = 1; i < siblings.length; i++) {
    if (siblings[i].order - siblings[i - 1].order < 1e-6) needs = true
  }
  if (!needs) return
  siblings.forEach((node, i) => {
    node.order = i + 1
  })
}

function pruneTrash(doc, days) {
  if (days <= 0) return
  const cutoff = Date.now() - days * 24 * 3600 * 1000
  doc.trash = doc.trash.filter((entry) => new Date(entry.deletedAt).getTime() >= cutoff)
}
