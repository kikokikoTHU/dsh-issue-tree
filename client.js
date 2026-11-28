/**
 * dsh-issue-tree — the browser half.
 *
 * A main-panel page plus a sidebar entry. The host serves the data over
 * /api/issue-tree/rpc; this module never imports a Harness package and styles
 * itself with --dsw-alias-* tokens only.
 */

window.__ModuleLoader__.load({
  id: 'dsh-issue-tree',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'issueTree'
    const PANEL_ID = 'issue-tree'
    const RPC = '/api/issue-tree/rpc'

    const CSS = [
      '.it-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:13px;}',
      '.it-toolbar{display:flex;align-items:center;gap:8px;flex:none;flex-wrap:wrap;row-gap:6px;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1,#e5e7eb);}',
      '.it-title{font-weight:600;font-size:14px;margin-inline-end:4px;white-space:nowrap;}',
      '.it-search{flex:1;min-width:80px;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:6px;background:var(--dsw-alias-bg-layer-2,#f6f8fa);color:inherit;font:inherit;}',
      '.it-search:focus{outline:2px solid var(--dsw-alias-brand-primary,#1f6feb);outline-offset:-2px;}',
      '.it-btn{height:28px;padding:0 9px;border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:6px;background:transparent;color:inherit;font:inherit;cursor:pointer;white-space:nowrap;}',
      '.it-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
      '.it-btn.primary{border-color:var(--dsw-alias-brand-primary,#1f6feb);color:var(--dsw-alias-brand-primary,#1f6feb);font-weight:500;}',
      '.it-btn[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-3,#eaeef2);border-color:var(--dsw-alias-border-l2,#d0d7de);}',
      '.it-body{display:flex;flex:1;min-height:0;}',
      '.it-tree{flex:none;width:340px;min-width:220px;max-width:46%;overflow:auto;border-inline-end:1px solid var(--dsw-alias-border-l1,#e5e7eb);padding:6px 0 24px;}',
      '.it-detail{flex:1;min-width:0;overflow:auto;padding:14px 18px 32px;}',
      '.it-row{display:flex;align-items:center;gap:6px;height:26px;padding-inline:8px;border-radius:5px;cursor:default;white-space:nowrap;}',
      '.it-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.10));}',
      '.it-row[data-selected="true"]{background:var(--dsw-alias-bg-layer-3,#eaeef2);}',
      '.it-chevron{flex:none;width:16px;height:16px;border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#8b949e);cursor:pointer;padding:0;line-height:14px;}',
      '.it-dot{flex:none;width:14px;height:14px;border:0;background:transparent;cursor:pointer;padding:0;font-size:11px;line-height:14px;color:var(--dsw-alias-label-tertiary,#8b949e);}',
      '.it-row-title{overflow:hidden;text-overflow:ellipsis;}',
      '.it-badge{flex:none;font-size:11px;color:var(--dsw-alias-label-tertiary,#8b949e);font-variant-numeric:tabular-nums;}',
      '.it-chip{flex:none;font-size:10px;padding:0 5px;border-radius:4px;background:var(--dsw-alias-bg-layer-3,#eaeef2);color:var(--dsw-alias-label-secondary,#57606a);}',
      '.it-chip.review{background:var(--dsw-alias-state-warning-bg,rgba(210,153,34,.16));color:var(--dsw-alias-state-warning-primary,#9a6700);}',
      '.it-chip.due{color:var(--dsw-alias-state-error-primary,#cf222e);background:transparent;}',
      '.it-empty{padding:28px;text-align:center;color:var(--dsw-alias-label-tertiary,#8b949e);line-height:1.7;}',
      '.it-h1{font-size:18px;font-weight:600;margin:0 0 4px;}',
      '.it-path{color:var(--dsw-alias-label-tertiary,#8b949e);font-size:12px;margin-bottom:12px;word-break:break-all;}',
      '.it-field{display:flex;flex-direction:column;gap:4px;margin-bottom:12px;}',
      '.it-label{font-size:11px;color:var(--dsw-alias-label-secondary,#57606a);}',
      '.it-input,.it-textarea,.it-select{width:100%;box-sizing:border-box;padding:5px 8px;border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:6px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;font:inherit;}',
      '.it-input:focus,.it-textarea:focus,.it-select:focus{outline:2px solid var(--dsw-alias-brand-primary,#1f6feb);outline-offset:-2px;}',
      '.it-textarea{min-height:84px;resize:vertical;line-height:1.55;}',
      '.it-rowline{display:flex;gap:8px;flex-wrap:wrap;}',
      '.it-rowline>*{flex:1;min-width:110px;}',
      '.it-section{margin-top:18px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1,#e5e7eb);}',
      '.it-section h4{margin:0 0 8px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#57606a);}',
      '.it-note{display:flex;gap:8px;padding:4px 0;font-size:12px;line-height:1.5;}',
      '.it-note time{flex:none;color:var(--dsw-alias-label-tertiary,#8b949e);font-variant-numeric:tabular-nums;}',
      '.it-link{display:flex;align-items:center;gap:6px;font-size:12px;padding:2px 0;}',
      '.it-link code{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.it-danger{color:var(--dsw-alias-state-error-primary,#cf222e);}',
      '.it-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;}',
      '.it-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:8px 14px;border-radius:8px;background:var(--dsw-alias-bg-layer-3,#30363d);color:var(--dsw-alias-label-primary,#fff);box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:50;}',
      '.it-toast button{border:0;background:transparent;color:var(--dsw-alias-brand-primary,#79c0ff);font:inherit;cursor:pointer;}',
      '.it-modal{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.35);z-index:60;}',
      '.it-modal-card{width:min(560px,90vw);max-height:80vh;overflow:auto;background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:10px;padding:16px;}',
      '.it-flat-group{padding:10px 2px 2px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary,#57606a);}',
      '.it-flat-row{display:flex;align-items:center;gap:8px;height:30px;padding:0 6px;border-radius:5px;cursor:default;}',
      '.it-flat-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.10));}',
      '.it-flat-path{color:var(--dsw-alias-label-tertiary,#8b949e);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '@media(max-width:720px){.it-tree{width:100%;max-width:none;border:0;}.it-body{flex-direction:column;}.it-detail{display:none;}.it-body[data-detail="true"] .it-tree{display:none;}.it-body[data-detail="true"] .it-detail{display:block;}}',
      '.it-header-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#57606a);cursor:pointer;}',
      '.it-header-btn:hover,.it-header-btn[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,#1f2328);}',
      '.it-float{position:fixed;display:flex;flex-direction:column;width:min(720px,calc(100vw - 32px));height:min(72vh,640px);background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:10px;box-shadow:0 16px 48px rgba(0,0,0,.28);overflow:hidden;z-index:40;}',
      '.it-float .it-root{height:100%;}',
      '.it-float .it-tree{width:250px;}',
      '.it-float .it-detail{padding:10px 14px 20px;}',
      '@media(max-width:720px){.it-float{right:8px !important;left:8px;width:auto;height:min(82vh,640px);}}',
      '.it-pin[aria-pressed="true"]{color:var(--dsw-alias-brand-primary,#1f6feb);border-color:var(--dsw-alias-brand-primary,#1f6feb);}',
    ].join('\n')

    async function rpc(op, args = {}) {
      const response = await fetch(RPC, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-issue-tree-client': '1' },
        body: JSON.stringify({ op, args }),
      })
      if (response.status === 403) throw new Error('本地请求被拒绝（缺少客户端头或来源不符）')
      let payload
      try {
        payload = await response.json()
      } catch {
        throw new Error(`主机返回了非 JSON 响应（HTTP ${response.status}）`)
      }
      if (payload.ok !== true) {
        const error = new Error(payload.error?.message ?? '请求失败')
        error.code = payload.error?.code
        error.details = payload.error?.details
        throw error
      }
      return payload.value
    }

    const STATUS_MARK = { open: '○', doing: '◐', blocked: '⊘', review: '◎', done: '●', cancelled: '✕' }
    const STATUS_LABEL = { open: '未开始', doing: '进行中', blocked: '受阻', review: '待确认', done: '已完成', cancelled: '已取消' }

    function statusColor(status) {
      if (status === 'done') return 'var(--dsw-alias-state-success-primary,#1a7f37)'
      if (status === 'review') return 'var(--dsw-alias-state-warning-primary,#9a6700)'
      if (status === 'blocked') return 'var(--dsw-alias-state-error-primary,#cf222e)'
      if (status === 'doing') return 'var(--dsw-alias-brand-primary,#1f6feb)'
      if (status === 'cancelled') return 'var(--dsw-alias-label-tertiary,#8b949e)'
      return 'var(--dsw-alias-label-tertiary,#8b949e)'
    }

    function makeIndex(nodes) {
      const byId = new Map()
      const children = new Map()
      for (const node of nodes) byId.set(node.id, node)
      for (const node of nodes) {
        const key = node.parentId
        if (!children.has(key)) children.set(key, [])
        children.get(key).push(node)
      }
      for (const list of children.values()) list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      return { byId, children }
    }

    function pathOf(index, node) {
      const parts = [node.slug]
      let current = node
      const seen = new Set([node.id])
      while (current.parentId !== null) {
        if (seen.has(current.parentId)) break
        seen.add(current.parentId)
        const parent = index.byId.get(current.parentId)
        if (parent === undefined) break
        parts.unshift(parent.slug)
        current = parent
      }
      return '/' + parts.join('/')
    }

    function statsOf(index, id) {
      const node = index.byId.get(id)
      if (node === undefined) return { total: 0, done: 0 }
      const kids = index.children.get(id) ?? []
      if (kids.length === 0) return { total: 1, done: node.status === 'done' ? 1 : 0 }
      let total = 0
      let done = 0
      for (const kid of kids) {
        const stats = statsOf(index, kid.id)
        total += stats.total
        done += stats.done
      }
      return { total, done }
    }

    function handoffPrompt(node, index) {
      const lines = [`处理待办树里的节点 ${pathOf(index, node)}`, '', `# ${node.title}`]
      if (node.body) lines.push('', node.body)
      if ((node.steps ?? []).length > 0) {
        lines.push('', '步骤：', ...(node.steps ?? []).map((step, at) => `${at + 1}. ${step.text}${step.done ? '（已完成）' : ''}`))
      }
      if (node.externalRef) lines.push('', `编号：${node.externalRef}`)
      lines.push('', '先用 issue_tree_get 读全文；完成后用 issue_tree_done 提交待审，不要说「已完成」。')
      return lines.join('\n')
    }

    function descendantsOf(index, id) {
      const out = new Set()
      const stack = [...(index.children.get(id) ?? [])]
      while (stack.length > 0) {
        const node = stack.pop()
        out.add(node.id)
        stack.push(...(index.children.get(node.id) ?? []))
      }
      return out
    }

    function dueLabel(dueAt) {
      if (!dueAt) return null
      const date = new Date(dueAt)
      const now = new Date()
      const days = Math.floor((new Date(date.getFullYear(), date.getMonth(), date.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000)
      if (days < 0) return `逾期 ${-days} 天`
      if (days === 0) return '今天'
      if (days === 1) return '明天'
      return `${date.getMonth() + 1}-${String(date.getDate()).padStart(2, '0')}`
    }

    function groupOf(node) {
      if (!node.dueAt) return '以后 / 无日期'
      const date = new Date(node.dueAt)
      const now = new Date()
      const days = Math.floor((new Date(date.getFullYear(), date.getMonth(), date.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000)
      if (days < 0) return '逾期'
      if (days === 0) return '今天'
      if (days <= 7) return '一周内'
      return '以后 / 无日期'
    }

    function Toolbar({ stats, view, onView, query, onQuery, onNewRoot, onTrash, onRefresh, onImport, chrome }) {
      return h(
        'div',
        { className: 'it-toolbar' },
        h('span', { className: 'it-title' }, '待办树'),
        h('span', { className: 'it-badge' }, `${stats.open ?? 0} 未完成 · ${stats.review ?? 0} 待确认`),
        h('input', {
          className: 'it-search',
          placeholder: '搜索标题、正文、标签、编号…',
          value: query,
          onChange: (event) => onQuery(event.target.value),
        }),
        h('button', { className: 'it-btn', 'aria-pressed': view === 'tree', onClick: () => onView('tree') }, '树'),
        h('button', { className: 'it-btn', 'aria-pressed': view === 'flat', onClick: () => onView('flat') }, '清单'),
        h('button', { className: 'it-btn primary', onClick: onNewRoot }, '新建项目'),
        h('button', { className: 'it-btn', onClick: onImport }, '导入'),
        h('button', { className: 'it-btn', onClick: onTrash }, '回收站'),
        h('button', { className: 'it-btn', onClick: onRefresh }, '刷新'),
        chrome
          ? h('button', {
            className: 'it-btn it-pin',
            'aria-pressed': chrome.pinned,
            title: chrome.pinned ? '已固定，点击取消固定' : '固定悬浮窗，点击外部不关闭',
            onClick: chrome.onTogglePin,
          }, chrome.pinned ? '已固定' : '固定')
          : null,
        chrome ? h('button', { className: 'it-btn', title: '关闭', onClick: chrome.onClose }, '×') : null,
      )
    }

    function Row({ node, depth, index, expanded, selected, checked, onToggleSelect, onToggle, onSelect, onCycle, onDelete, onDragStart, onDropNode }) {
      const kids = index.children.get(node.id) ?? []
      const hasKids = kids.length > 0
      const open = expanded.has(node.id)
      const stats = statsOf(index, node.id)
      const due = dueLabel(node.dueAt)
      return h(
        'div',
        {
          className: 'it-row',
          draggable: true,
          'data-selected': String(selected),
          'data-archived': String(node.archived === true),
          style: { paddingInlineStart: 8 + Math.min(depth, 5) * 14, opacity: node.archived === true ? 0.55 : 1 },
          onClick: () => onSelect(node.id),
          onDragStart: (event) => {
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', node.id)
            onDragStart(node.id)
          },
          onDragOver: (event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
          },
          onDrop: (event) => {
            event.preventDefault()
            event.stopPropagation()
            const id = event.dataTransfer.getData('text/plain')
            if (id && id !== node.id) onDropNode(id, node.id)
          },
          title: pathOf(index, node),
        },
        h('input', {
          type: 'checkbox',
          checked: checked === true,
          style: { flex: 'none', margin: 0 },
          onClick: (event) => event.stopPropagation(),
          onChange: () => onToggleSelect(node.id),
          'aria-label': '选择',
        }),
        hasKids
          ? h('button', { className: 'it-chevron', onClick: (event) => { event.stopPropagation(); onToggle(node.id) }, 'aria-label': open ? '收起' : '展开' }, open ? '▾' : '▸')
          : h('span', { className: 'it-chevron' }),
        h(
          'button',
          {
            className: 'it-dot',
            style: { color: statusColor(node.status) },
            title: `${STATUS_LABEL[node.status]}；点击推进状态`,
            onClick: (event) => { event.stopPropagation(); onCycle(node) },
          },
          STATUS_MARK[node.status] ?? '○',
        ),
        h('span', { className: 'it-row-title' }, node.title),
        node.status === 'review' ? h('span', { className: 'it-chip review' }, '待确认') : null,
        hasKids ? h('span', { className: 'it-badge' }, `${stats.done}/${stats.total}`) : null,
        due ? h('span', { className: 'it-chip due' }, due) : null,
        node.priority ? h('span', { className: 'it-chip' }, node.priority) : null,
        h('button', {
          className: 'it-dot',
          title: '删除这一枝',
          onClick: (event) => { event.stopPropagation(); onDelete(node) },
        }, '✕'),
      )
    }

    function TreeView({ index, roots, expanded, selected, selectedIds, query, onToggle, onSelect, onCycle, onDelete, onDragStart, onDropNode, onToggleSelect }) {
      const visible = []
      const walk = (nodes, depth) => {
        for (const node of nodes) {
          visible.push({ node, depth })
          const kids = index.children.get(node.id) ?? []
          if (kids.length > 0 && (expanded.has(node.id) || query.length > 0)) walk(kids, depth + 1)
        }
      }
      walk(roots, 0)
      const needle = query.trim().toLowerCase()
      const shown = needle.length === 0 ? visible : visible.filter(({ node }) => {
        const hay = `${node.title} ${node.body ?? ''} ${(node.tags ?? []).join(' ')} ${node.externalRef ?? ''}`.toLowerCase()
        return hay.includes(needle) || (index.children.get(node.id) ?? []).some((kid) => `${kid.title} ${kid.body ?? ''}`.toLowerCase().includes(needle))
      })
      if (shown.length === 0) {
        return h('div', { className: 'it-empty' }, needle.length > 0 ? '没有匹配的节点。' : '还没有节点。点「新建项目」开始。')
      }
      return shown.map(({ node, depth }) =>
        h(Row, {
          key: node.id,
          node,
          depth,
          index,
          expanded,
          selected: selected === node.id,
          checked: selectedIds.has(node.id),
          onToggleSelect,
          onToggle,
          onSelect,
          onCycle,
          onDelete,
          onDragStart,
          onDropNode,
        }),
      )
    }

    function FlatView({ index, leaves, selected, onSelect, onCycle }) {
      const groups = new Map()
      for (const node of leaves) {
        const key = groupOf(node)
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(node)
      }
      const order = ['逾期', '今天', '一周内', '以后 / 无日期']
      const rows = []
      for (const key of order) {
        const list = groups.get(key)
        if (list === undefined || list.length === 0) continue
        rows.push(h('div', { key: `g-${key}`, className: 'it-flat-group' }, key))
        for (const node of list) {
          rows.push(
            h(
              'div',
              { key: node.id, className: 'it-flat-row', onClick: () => onSelect(node.id) },
              h('button', {
                className: 'it-dot',
                style: { color: statusColor(node.status) },
                onClick: (event) => { event.stopPropagation(); onCycle(node) },
              }, STATUS_MARK[node.status] ?? '○'),
              h('span', { className: 'it-row-title' }, node.title),
              h('span', { className: 'it-flat-path' }, pathOf(index, node)),
            ),
          )
        }
      }
      if (rows.length === 0) return h('div', { className: 'it-empty' }, '没有未完成的叶子节点。')
      return rows
    }

    function Section({ title, children }) {
      return h('div', { className: 'it-section' }, h('h4', null, title), children)
    }

    function Detail({ node, index, onPatch, onAddChild, onDelete, onReview, onMove, onAddNote, onHandoff }) {
      const [title, setTitle] = useState(node.title)
      const [body, setBody] = useState(node.body ?? '')
      const [note, setNote] = useState('')
      const [stepText, setStepText] = useState('')
      const [tagText, setTagText] = useState((node.tags ?? []).join(', '))
      const [linkKind, setLinkKind] = useState('file')
      const [linkValue, setLinkValue] = useState('')

      const patch = (fields) => onPatch(node.id, fields)
      const stats = statsOf(index, node.id)
      const kids = index.children.get(node.id) ?? []
      const setStatus = (status) => patch({ status })

      return h(
        'div',
        null,
        h('input', {
          className: 'it-input',
          style: { fontSize: 17, fontWeight: 600, border: '1px solid transparent', padding: '4px 6px' },
          value: title,
          onChange: (event) => setTitle(event.target.value),
          onBlur: () => { if (title.trim() && title !== node.title) patch({ title: title.trim() }) },
        }),
        h('div', { className: 'it-path' }, pathOf(index, node), node.externalRef ? ` · ${node.externalRef}` : '', ` · ${stats.done}/${stats.total}`),
        h(
          'div',
          { className: 'it-rowline' },
          h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, '状态'),
            h('select', { className: 'it-select', value: node.status, onChange: (event) => setStatus(event.target.value) },
              Object.keys(STATUS_LABEL).map((status) => h('option', { key: status, value: status }, STATUS_LABEL[status])))),
          h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, '优先级'),
            h('select', {
              className: 'it-select',
              value: node.priority ?? '',
              onChange: (event) => patch({ priority: event.target.value === '' ? null : event.target.value }),
            }, h('option', { value: '' }, '无'), ['P0', 'P1', 'P2', 'P3'].map((p) => h('option', { key: p, value: p }, p)))),
          h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, '截止'),
            h('input', {
              className: 'it-input',
              type: 'date',
              value: node.dueAt ? String(node.dueAt).slice(0, 10) : '',
              onChange: (event) => patch({ dueAt: event.target.value ? `${event.target.value}T12:00:00.000Z` : null }),
            })),
        ),
        h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, '标签（逗号分隔）'),
          h('input', {
            className: 'it-input',
            value: tagText,
            onChange: (event) => setTagText(event.target.value),
            onBlur: () => {
              const tags = tagText.split(',').map((tag) => tag.trim()).filter(Boolean)
              if (tags.join(',') !== (node.tags ?? []).join(',')) patch({ tags })
            },
          })),
        h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, '描述'),
          h('textarea', {
            className: 'it-textarea',
            value: body,
            onChange: (event) => setBody(event.target.value),
            onBlur: () => { if (body !== (node.body ?? '')) patch({ body }) },
          })),

        h(Section, { title: `步骤 ${(node.steps ?? []).filter((step) => step.done).length}/${(node.steps ?? []).length}` },
          (node.steps ?? []).map((step, at) =>
            h('label', { key: at, className: 'it-note', style: { alignItems: 'center' } },
              h('input', {
                type: 'checkbox',
                checked: step.done,
                onChange: () => {
                  const steps = (node.steps ?? []).map((item, index_) => (index_ === at ? { ...item, done: !item.done } : item))
                  patch({ steps })
                },
              }),
              h('span', null, step.text),
              h('button', {
                className: 'it-btn',
                style: { height: 20, padding: '0 5px', marginInlineStart: 'auto' },
                onClick: () => patch({ steps: (node.steps ?? []).filter((_, index_) => index_ !== at) }),
              }, '×'))),
          h('div', { className: 'it-rowline', style: { marginTop: 6 } },
            h('input', {
              className: 'it-input',
              placeholder: '加一步…',
              value: stepText,
              onChange: (event) => setStepText(event.target.value),
              onKeyDown: (event) => {
                if (event.key !== 'Enter' || stepText.trim().length === 0) return
                patch({ steps: [...(node.steps ?? []), { text: stepText.trim(), done: false }] })
                setStepText('')
              },
            }))),

        h(Section, { title: `关联 ${(node.links ?? []).length}` },
          (node.links ?? []).map((link, at) =>
            h('div', { key: at, className: 'it-link' },
              h('span', { className: 'it-chip' }, link.kind),
              h('code', null, link.value),
              h('button', {
                className: 'it-btn',
                style: { height: 20, padding: '0 5px' },
                onClick: () => patch({ links: (node.links ?? []).filter((_, index_) => index_ !== at) }),
              }, '×'))),
          h('div', { className: 'it-rowline', style: { marginTop: 6 } },
            h('select', { className: 'it-select', value: linkKind, onChange: (event) => setLinkKind(event.target.value), style: { flex: '0 0 90px' } },
              h('option', { value: 'file' }, '文件'), h('option', { value: 'url' }, '网址'), h('option', { value: 'node' }, '节点')),
            h('input', {
              className: 'it-input',
              placeholder: '绝对路径 / https://… / n_…',
              value: linkValue,
              onChange: (event) => setLinkValue(event.target.value),
              onKeyDown: (event) => {
                if (event.key !== 'Enter' || linkValue.trim().length === 0) return
                patch({ links: [...(node.links ?? []), { kind: linkKind, value: linkValue.trim() }] })
                setLinkValue('')
              },
            }))),

        h(Section, { title: `进展 ${(node.notes ?? []).length}` },
          (node.notes ?? []).slice(-8).map((item, at) =>
            h('div', { key: at, className: 'it-note' },
              h('time', null, String(item.at).slice(5, 16).replace('T', ' ')),
              h('span', null, item.text))),
          h('div', { className: 'it-rowline', style: { marginTop: 6 } },
            h('input', {
              className: 'it-input',
              placeholder: '记一条进展，回车保存',
              value: note,
              onChange: (event) => setNote(event.target.value),
              onKeyDown: (event) => {
                if (event.key !== 'Enter' || note.trim().length === 0) return
                onAddNote(node.id, note.trim())
                setNote('')
              },
            }))),

        node.status === 'review'
          ? h('div', { className: 'it-actions' },
            h('button', { className: 'it-btn primary', onClick: () => onReview(node.id, 'confirm') }, '确认完成'),
            h('button', { className: 'it-btn', onClick: () => onReview(node.id, 'reject') }, '退回'))
          : null,

        h('div', { className: 'it-actions' },
          h('button', { className: 'it-btn', onClick: () => onAddChild(node.id) }, '加子项'),
          h('button', { className: 'it-btn', onClick: () => onMove(node.id) }, '移动到…'),
          onHandoff ? h('button', { className: 'it-btn', onClick: () => onHandoff(node) }, '交给新会话') : null,
          h('button', { className: 'it-btn it-danger', onClick: () => onDelete(node) }, '删除这一枝')),

        kids.length > 0
          ? h(Section, { title: `子项 ${kids.length}` },
            kids.map((kid) => h('div', { key: kid.id, className: 'it-link' },
              h('span', { style: { color: statusColor(kid.status) } }, STATUS_MARK[kid.status]),
              h('code', null, kid.title))))
          : null,
      )
    }

    function MoveDialog({ nodes, index, movingId, onCancel, onConfirm }) {
      const blocked = descendantsOf(index, movingId)
      const [target, setTarget] = useState('')
      const options = nodes
        .filter((node) => node.id !== movingId && !blocked.has(node.id))
        .map((node) => h('option', { key: node.id, value: node.id }, pathOf(index, node)))
      return h('div', { className: 'it-modal', onClick: onCancel },
        h('div', { className: 'it-modal-card', onClick: (event) => event.stopPropagation() },
          h('h3', { style: { marginTop: 0 } }, '移动到'),
          h('select', { className: 'it-select', value: target, onChange: (event) => setTarget(event.target.value) },
            h('option', { value: '' }, '— 顶层（项目根）'),
            options),
          h('div', { className: 'it-actions' },
            h('button', { className: 'it-btn primary', onClick: () => onConfirm(target === '' ? null : target) }, '移动'),
            h('button', { className: 'it-btn', onClick: onCancel }, '取消'))))
    }

    function TrashDialog({ trash, onCancel, onRestore }) {
      return h('div', { className: 'it-modal', onClick: onCancel },
        h('div', { className: 'it-modal-card', onClick: (event) => event.stopPropagation() },
          h('h3', { style: { marginTop: 0 } }, '回收站'),
          trash.length === 0 ? h('p', null, '回收站是空的。') : null,
          trash.map((entry) => h('div', { key: entry.id, className: 'it-link' },
            h('span', null, `${entry.title}（${entry.count} 项）`),
            h('button', { className: 'it-btn', onClick: () => onRestore(entry.id) }, '还原'))),
          h('div', { className: 'it-actions' }, h('button', { className: 'it-btn', onClick: onCancel }, '关闭'))))
    }

    function ImportDialog({ onCancel, onDone }) {
      const [markdown, setMarkdown] = useState('')
      const [originDir, setOriginDir] = useState('')
      const [preview, setPreview] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)

      const runPreview = async () => {
        setBusy(true)
        setError(null)
        try {
          setPreview(await rpc('importPreview', { markdown, originDir: originDir.trim().length > 0 ? originDir.trim() : null }))
        } catch (problem) {
          setError(problem.message)
        } finally {
          setBusy(false)
        }
      }

      const runImport = async () => {
        setBusy(true)
        setError(null)
        try {
          await rpc('importApply', { markdown, originDir: originDir.trim().length > 0 ? originDir.trim() : null })
          onDone()
        } catch (problem) {
          setError(problem.message)
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'it-modal', onClick: onCancel },
        h('div', { className: 'it-modal-card', onClick: (event) => event.stopPropagation() },
          h('h3', { style: { marginTop: 0 } }, '导入 issues.md'),
          h('p', { className: 'it-label' }, '粘贴文件内容。带 T-xx / OQ-xx 编号的条目按编号去重：已存在则更新，不会重复创建。'),
          h('textarea', {
            className: 'it-textarea',
            style: { minHeight: 220 },
            placeholder: '# Issues\\n\\n## 任务\\n\\n- [ ] `T-01` **标题**：正文',
            value: markdown,
            onChange: (event) => setMarkdown(event.target.value),
          }),
          h('label', { className: 'it-field', style: { marginTop: 10 } },
            h('span', { className: 'it-label' }, '项目目录（可选，写进根节点）'),
            h('input', {
              className: 'it-input',
              placeholder: 'D:\\\\github\\\\shadow-of-playstation',
              value: originDir,
              onChange: (event) => setOriginDir(event.target.value),
            })),
          error !== null ? h('div', { className: 'it-label', style: { color: 'var(--dsw-alias-state-error-primary,#cf222e)' } }, error) : null,
          preview !== null
            ? h('div', { className: 'it-section' },
              h('h4', null, `根：${preview.root.create ? '将创建' : '复用'}「${preview.root.title}」`),
              h('div', { className: 'it-label' }, `新建 ${preview.counts.create} · 更新 ${preview.counts.update} · 合并 ${preview.counts.merge}`),
              preview.groups.map((group) =>
                h('div', { key: group.heading, className: 'it-link' },
                  h('span', { className: 'it-chip' }, group.create ? '新模块' : '已有'),
                  h('code', null, group.heading),
                  h('span', { className: 'it-badge' }, `${group.items.length} 条`))),
              preview.skipped.map((item) =>
                h('div', { key: item.heading, className: 'it-note', style: { color: 'var(--dsw-alias-label-secondary,#57606a)' } },
                  h('span', null, `跳过「${item.heading}」：${item.reason}`))))
            : null,
          h('div', { className: 'it-actions' },
            h('button', { className: 'it-btn', disabled: busy, onClick: runPreview }, '预览'),
            h('button', { className: 'it-btn primary', disabled: busy || markdown.trim().length === 0, onClick: runImport }, '导入'),
            h('button', { className: 'it-btn', onClick: onCancel }, '取消'))))
    }

    function IssueTreePage({ handoff, chrome }) {
      const [data, setData] = useState(null)
      const [error, setError] = useState(null)
      const [selected, setSelected] = useState(null)
      const [selectedIds, setSelectedIds] = useState(new Set())
      const [expanded, setExpanded] = useState(new Set())
      const [view, setView] = useState('tree')
      const [query, setQuery] = useState('')
      const [toast, setToast] = useState(null)
      const [moving, setMoving] = useState(null)
      const [trashOpen, setTrashOpen] = useState(false)
      const [importOpen, setImportOpen] = useState(false)
      const [dragging, setDragging] = useState(null)
      const [newRoot, setNewRoot] = useState('')
      const toastTimer = useRef(null)

      const load = useCallback(async () => {
        try {
          const value = await rpc('snapshot')
          setData(value)
          setError(null)
        } catch (problem) {
          setError(problem.message)
        }
      }, [])

      useEffect(() => {
        load()
        const timer = setInterval(load, 5000)
        const focus = () => load()
        window.addEventListener('focus', focus)
        return () => {
          clearInterval(timer)
          window.removeEventListener('focus', focus)
          if (toastTimer.current !== null) clearTimeout(toastTimer.current)
        }
      }, [load])

      const index = useMemo(() => makeIndex(data?.nodes ?? []), [data])
      const roots = useMemo(() => index.children.get(null) ?? [], [index])
      const leaves = useMemo(() => data?.nodes?.filter((node) => (index.children.get(node.id) ?? []).length === 0 && (node.status === 'open' || node.status === 'doing' || node.status === 'blocked' || node.status === 'review')) ?? [], [data, index])
      const node = selected !== null ? index.byId.get(selected) : null

      useEffect(() => {
        if (selected !== null && !index.byId.has(selected)) setSelected(null)
      }, [index, selected])

      const act = useCallback(async (op, args) => {
        try {
          const value = await rpc(op, args)
          await load()
          return value
        } catch (problem) {
          setError(problem.message)
          if (problem.code === 'has-open-children' && problem.details?.openChildren) {
            setError(`还有 ${problem.details.openCount} 个未完成子项，先处理它们：${problem.details.openChildren.map((child) => child.path).join('、')}`)
          }
          return null
        }
      }, [load])

      const cycle = useCallback(async (node_) => {
        if (node_.status === 'open') await act('update', { ref: node_.id, patch: { status: 'doing' }, by: 'human' })
        else if (node_.status === 'doing') await act('update', { ref: node_.id, status: 'done', by: 'human' })
        else if (node_.status === 'review') await act('review', { ref: node_.id, decision: 'confirm', by: 'human' })
        else if (node_.status === 'blocked') await act('update', { ref: node_.id, status: 'open', by: 'human' })
        else await act('update', { ref: node_.id, status: 'open', by: 'human' })
      }, [act])

      const removeNode = useCallback(async (node_) => {
        const value = await act('remove', { ref: node_.id, by: 'human' })
        if (value === null) return
        setSelected(null)
        setToast({ text: `已删除「${node_.title}」（${value.removed} 项）`, trashId: value.trashId })
        if (toastTimer.current !== null) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(null), 8000)
      }, [act])

      const patch = useCallback((id, fields) => act('update', { ref: id, patch: fields, by: 'human' }), [act])

      const toggleSelect = useCallback((id) => {
        setSelectedIds((current) => {
          const next = new Set(current)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }, [])

      const bulk = useCallback(async (kind) => {
        const ids = [...selectedIds]
        if (ids.length === 0) return
        if (kind === 'tag') {
          const tag = window.prompt('给选中的节点加一个标签')
          if (tag === null || tag.trim().length === 0) return
          for (const id of ids) {
            const item = index.byId.get(id)
            if (item === undefined) continue
            const tags = [...new Set([...(item.tags ?? []), tag.trim()])]
            await act('update', { ref: id, patch: { tags }, by: 'human' })
          }
        } else if (kind === 'done') {
          for (const id of ids) await act('update', { ref: id, patch: { status: 'done' }, by: 'human' })
        } else if (kind === 'archive') {
          for (const id of ids) await act('update', { ref: id, patch: { archived: true }, by: 'human' })
        } else if (kind === 'delete') {
          for (const id of ids) await act('remove', { ref: id, by: 'human' })
        }
        setSelectedIds(new Set())
      }, [act, index, selectedIds])

      const addRoot = useCallback(async () => {
        if (newRoot.trim().length === 0) return
        const value = await act('add', { title: newRoot.trim(), by: 'human' })
        if (value !== null) {
          setNewRoot('')
          setSelected(value.id)
        }
      }, [act, newRoot])

      const addChild = useCallback(async (parentId) => {
        const title = window.prompt('新子项标题')
        if (title === null || title.trim().length === 0) return
        const value = await act('add', { title: title.trim(), parent: parentId, by: 'human' })
        if (value !== null) {
          setExpanded((current) => new Set(current).add(parentId))
          setSelected(value.id)
        }
      }, [act])

      const onKeyDown = useCallback((event) => {
        const target = event.target
        if (target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
        if (event.key === 'n' && selected === null && newRoot.trim().length === 0) {
          event.preventDefault()
          const input = document.querySelector('.it-search')
          input?.focus()
        }
        if (event.key === 'Delete' && node !== null) {
          event.preventDefault()
          removeNode(node)
        }
      }, [node, removeNode, newRoot, selected])

      if (data === null) {
        return h('div', { className: 'it-root' }, h('div', { className: 'it-empty' }, error ?? '正在读取待办树…'))
      }

      return h(
        'div',
        { className: 'it-root', onKeyDown },
        h(Toolbar, {
          stats: data.stats ?? {},
          view,
          onView: setView,
          query,
          onQuery: setQuery,
          onNewRoot: () => {
            const title = window.prompt('项目根名称（例如 shadow-of-playstation）')
            if (title === null || title.trim().length === 0) return
            act('add', { title: title.trim(), by: 'human' }).then((value) => { if (value !== null) setSelected(value.id) })
          },
          onTrash: () => setTrashOpen(true),
          onRefresh: load,
          onImport: () => setImportOpen(true),
          chrome,
        }),
        error !== null ? h('div', { className: 'it-empty', style: { padding: '6px 12px', textAlign: 'start', color: 'var(--dsw-alias-state-error-primary,#cf222e)' } }, error) : null,
        selectedIds.size > 0
          ? h('div', { className: 'it-toolbar' },
            h('span', { className: 'it-label' }, `已选 ${selectedIds.size} 项`),
            h('button', { className: 'it-btn', onClick: () => bulk('done') }, '标为完成'),
            h('button', { className: 'it-btn', onClick: () => bulk('tag') }, '加标签'),
            h('button', { className: 'it-btn', onClick: () => bulk('archive') }, '归档'),
            h('button', { className: 'it-btn it-danger', onClick: () => bulk('delete') }, '删除'),
            h('button', { className: 'it-btn', onClick: () => setSelectedIds(new Set()) }, '清除选择'))
          : null,
        h('div', { className: 'it-body', 'data-detail': String(node !== null) },
          h('div', { className: 'it-tree' },
            view === 'tree'
              ? h(TreeView, {
                index,
                roots,
                expanded,
                selected,
                query,
                onToggle: (id) => setExpanded((current) => {
                  const next = new Set(current)
                  if (next.has(id)) next.delete(id)
                  else next.add(id)
                  return next
                }),
                onSelect: setSelected,
                onCycle: cycle,
                onDelete: removeNode,
                selectedIds,
                onToggleSelect: toggleSelect,
                onDragStart: setDragging,
                onDropNode: (id, parentId) => act('move', { ref: id, parent: parentId, by: 'human' }),
              })
              : h(FlatView, { index, leaves, selected, onSelect: setSelected, onCycle: cycle }),
            view === 'tree'
              ? h('div', {
                className: 'it-label',
                style: { padding: '12px', textAlign: 'center', opacity: dragging === null ? 0.45 : 1 },
                onDragOver: (event) => event.preventDefault(),
                onDrop: (event) => {
                  event.preventDefault()
                  const id = event.dataTransfer.getData('text/plain')
                  if (id) act('move', { ref: id, parent: null, by: 'human' })
                },
              }, '拖到空白处移到顶层')
              : null),
          node !== null
            ? h('div', { className: 'it-detail' },
              h(Detail, {
                key: node.id,
                node,
                index,
                onPatch: patch,
                onAddChild: addChild,
                onDelete: removeNode,
                onReview: (id, decision) => act('review', { ref: id, decision, by: 'human' }),
                onMove: setMoving,
                onAddNote: (id, text) => act('note', { ref: id, text, by: 'human' }),
                onHandoff: handoff ? (item) => handoff(handoffPrompt(item, index)) : null,
              }))
            : h('div', { className: 'it-detail' }, h('div', { className: 'it-empty' }, '左侧选一个节点查看详情。'))),
        toast !== null
          ? h('div', { className: 'it-toast' },
            h('span', null, toast.text),
            h('button', {
              onClick: async () => {
                if (toast.trashId) await act('restore', { trashId: toast.trashId })
                setToast(null)
              },
            }, '撤销'),
            h('button', { onClick: () => setToast(null) }, '关闭'))
          : null,
        moving !== null
          ? h(MoveDialog, {
            nodes: data.nodes,
            index,
            movingId: moving,
            onCancel: () => setMoving(null),
            onConfirm: async (parentId) => {
              await act('move', { ref: moving, parent: parentId, by: 'human' })
              setMoving(null)
            },
          })
          : null,
        trashOpen
          ? h(TrashDialog, {
            trash: data.trash ?? [],
            onCancel: () => setTrashOpen(false),
            onRestore: async (trashId) => {
              await act('restore', { trashId })
              setTrashOpen(false)
            },
          })
          : null,
        importOpen
          ? h(ImportDialog, {
            onCancel: () => setImportOpen(false),
            onDone: async () => {
              setImportOpen(false)
              await load()
            },
          })
          : null,
      )
    }

    function IssueTreeLauncher({ handoff }) {
      const [open, setOpen] = useState(false)
      const [pinned, setPinned] = useState(() => {
        try {
          return localStorage.getItem('issue-tree:pinned') === '1'
        } catch {
          return false
        }
      })
      const [anchor, setAnchor] = useState(null)
      const buttonRef = useRef(null)
      const panelRef = useRef(null)

      const toggle = () => {
        if (!open && buttonRef.current !== null) {
          const rect = buttonRef.current.getBoundingClientRect()
          setAnchor({
            top: Math.round(rect.bottom + 6),
            right: Math.max(8, Math.round(window.innerWidth - rect.right)),
          })
        }
        setOpen((current) => !current)
      }

      useEffect(() => {
        try {
          localStorage.setItem('issue-tree:pinned', pinned ? '1' : '0')
        } catch {
          // Private mode: the pin simply does not persist.
        }
      }, [pinned])

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          if (pinned) return
          if (panelRef.current?.contains(event.target)) return
          if (buttonRef.current?.contains(event.target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open, pinned])

      return h(
        React.Fragment,
        null,
        h('button', {
          ref: buttonRef,
          className: 'it-header-btn',
          'aria-expanded': open,
          'aria-label': '待办树',
          title: '待办树',
          onClick: toggle,
        }, h(TreeIcon)),
        open && anchor !== null
          ? h('div', {
            ref: panelRef,
            className: 'it-float',
            role: 'dialog',
            'aria-label': '待办树',
            style: { top: anchor.top, right: anchor.right },
          },
          h(IssueTreePage, {
            handoff,
            chrome: {
              pinned,
              onTogglePin: () => setPinned((current) => !current),
              onClose: () => setOpen(false),
            },
          }))
          : null,
      )
    }

    function TreeIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M6 4v13a3 3 0 0 0 3 3h5' }),
        h('path', { d: 'M6 4h7a3 3 0 0 1 3 3v2' }),
        h('circle', { cx: 6, cy: 4, r: 1.6, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 18, cy: 12, r: 1.6, fill: 'currentColor', stroke: 'none' }))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const dictionaries = {
          zh: { panel: '待办' },
          en: { panel: 'Issues' },
        }
        let t = (key) => (key === 'panel' ? '待办' : key)
        try {
          if (ctx.locale !== undefined && typeof ctx.locale.register === 'function') {
            ctx.effect(() => ctx.locale.register(NS, dictionaries))
            t = ctx.locale.bind(NS)
          }
        } catch {
          // Locale is optional; the panel falls back to its own labels.
        }

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = 'dsh-issue-tree'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => style.remove()
        })

        const handoff = (prompt) => {
          try {
            const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined
            if (workspace !== undefined && typeof workspace.startSession === 'function') {
              workspace.startSession(undefined, { prompt, whenDraftExists: 'append' })
            }
          } catch {
            // Without the workspace controller the hand-off button simply does nothing.
          }
        }

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: PANEL_ID,
          order: -15,
          locale: NS,
          inject: () => ({ handoff }),
        }, IssueTreeLauncher))
      },
    }
  },
})
