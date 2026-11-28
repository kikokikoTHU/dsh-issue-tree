/** Markdown export: the readable, greppable copy of the tree. Import is deliberately not supported. */

/**
 * Render the whole tree as Markdown, one `##` per root and one task line per leaf.
 * @param {ReturnType<import('./tree.js').buildIndex>} index node index
 * @param {string} title document title
 * @returns {string} markdown text
 */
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
