/**
 * Markdown import/export for issues.md-shaped files.
 * Import is idempotent when nodes carry an `externalRef`: existing refs are updated, not duplicated.
 */

const TASK_RE = /^\s*[-*]\s*\[( |x|X)\]\s*(?:`([^`]+)`\s*)?(.*)$/
const HEADING_RE = /^(#{1,6})\s+(.*)$/
const RESOLVED_RE = /→\s*已定[:：]\s*(.*)$/

function stripBold(text) {
  return text.replace(/\*\*(.+?)\*\*/g, '$1').trim()
}

/**
 * Parse an issues.md document into a root title plus groups.
 * Unknown lines (prose, blank lines, tables) are ignored.
 */
export function parseIssuesMarkdown(text, fallbackTitle = 'Imported') {
  const lines = String(text).split(/\r?\n/)
  let rootTitle = null
  const groups = []
  let current = null
  let title = null
  let body = []

  const flush = () => {
    if (current === null || title === null) return
    const refMatch = current.ref
    groups[groups.length - 1].items.push({
      title: stripBold(title),
      body: body.join('\n').trim(),
      status: current.done ? 'done' : 'open',
      externalRef: refMatch ?? null,
      note: current.note ?? null,
    })
    title = null
    body = []
  }

  for (const line of lines) {
    const heading = HEADING_RE.exec(line)
    if (heading !== null) {
      flush()
      const level = heading[1].length
      const headingText = heading[2].trim()
      if (level === 1) {
        if (rootTitle === null) rootTitle = headingText
        current = null
        continue
      }
      current = { ref: null, done: false, note: null }
      groups.push({ heading: headingText, items: [] })
      continue
    }
    const task = TASK_RE.exec(line)
    if (task !== null && current !== null && groups.length > 0) {
      flush()
      const done = task[1].toLowerCase() === 'x'
      const ref = task[2] ?? null
      const rest = task[3].trim()
      const resolved = RESOLVED_RE.exec(rest)
      const withoutResolved = resolved !== null ? rest.slice(0, resolved.index).trim() : rest
      const colonAt = withoutResolved.search(/[：:]/)
      title = colonAt > 0 ? withoutResolved.slice(0, colonAt) : withoutResolved
      body = colonAt > 0 ? [withoutResolved.slice(colonAt + 1).trim()] : []
      current = { ref, done, note: resolved !== null ? resolved[1].trim() : null }
      continue
    }
    if (title !== null && line.trim().length > 0 && !line.trim().startsWith('#')) {
      body.push(line.trim())
    }
  }
  flush()
  return { rootTitle: rootTitle ?? fallbackTitle, groups }
}

/** Render the whole tree as Markdown, one `##` per root child and one task line per leaf. */
export function exportMarkdown(index, title = 'Issues') {
  const out = [`# ${title}`, '']
  const roots = [...index.byId.values()].filter((node) => node.parentId === null)
  roots.sort((a, b) => a.order - b.order)
  for (const root of roots) {
    out.push(`## ${root.title}`, '')
    const walk = (node, level) => {
      const kids = (index.children.get(node.id) ?? []).slice()
      if (kids.length === 0) {
        const box = node.status === 'done' ? 'x' : ' '
        const ref = node.externalRef !== null ? `\`${node.externalRef}\` ` : ''
        const firstLine = node.body.split('\n')[0] ?? ''
        out.push(`${'  '.repeat(level)}- [${box}] ${ref}**${node.title}**${firstLine.length > 0 ? `：${firstLine}` : ''}`)
        return
      }
      out.push(`${'  '.repeat(level)}- ${node.title}`)
      for (const kid of kids) walk(kid, level + 1)
    }
    for (const child of [...(index.children.get(root.id) ?? [])]) walk(child, 0)
    out.push('')
  }
  return out.join('\n')
}
