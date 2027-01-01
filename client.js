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

    const DICTIONARIES = {
      zh: {
        panel: '待办',
        title: '待办树',
        openWord: '未完成',
        doneWord: '已完成',
        search: '搜索…',
        newRoot: '新建项目',
        confirm: '确定',
        cancel: '取消',
        hideDone: '隐藏已完成项',
        showDone: '显示已完成项',
        opacity: '不透明度',
        moreActions: '更多选项',
        resetLayout: '重置位置与大小',
        clearSearch: '清除搜索',
        copySession: '复制会话 id',
        sessionCopied: '已复制会话 id',
        linkShort: '关联',
        analyzeShort: '分析',
        runShort: '运行',
        contextBadge: '上下文',
        matchBadge: '匹配',
        resize: '调整大小',
        expandRow: '展开',
        collapseRow: '收起',
        selectRow: '选择此行',
        autoLinkTitle: '创建时自动关联会话',
        autoLinkSectionTitle: '会话关联',
        autoLinkHint: '在面板中新建项目、分类或待办后，自动关联当前 session',
        autoLinkNoSession: '当前会话无法识别，未能自动关联',
        select: '多选',
        exitSelect: '退出多选',
        session: '会话',
        notLinked: '未关联',
        linkSession: '关联当前会话',
        relinkSession: '重新关联',
        unlinkSession: '解除关联',
        runInSession: '在关联会话里开始处理',
        analyzeInSession: '在关联会话里分析这个待办',
        analyzeSentPrefix: '已发送分析到 ',
        analyzeSentSuffix: ' 会话',
        linkedPrefix: '已关联 ',
        linkedSuffix: ' 个节点',
        runSentPrefix: '已发送到 ',
        runSentSuffix: ' 会话',
        pinHint: '固定悬浮窗，点击外部不关闭',
        unpinHint: '已固定，点击取消固定',
        pinLabel: '固定悬浮窗',
        unpinLabel: '取消固定',
        close: '关闭',
        selectedPrefix: '已选 ',
        selectedSuffix: ' 项',
        markDone: '标为完成',
        delete: '删除',
        purgePrefix: '删除已完成（',
        purgeSuffix: '）',
        cycleHint: '；点击切换完成状态',
        deleteBranch: '删除这一枝',
        noMatch: '没有匹配的节点。',
        doneHidden: '已完成项已隐藏。点工具条的眼镜图标显示。',
        emptyTree: '还没有节点。点「新建项目」开始。',
        dropToRoot: '拖到空白处移到顶层',
        overduePrefix: '逾期 ',
        overdueSuffix: ' 天',
        today: '今天',
        tomorrow: '明天',
        status: '状态',
        priority: '优先级',
        na: 'N/A',
        none: '无',
        due: '截止',
        tags: '标签（逗号分隔）',
        workdir: '工作目录（项目根用）',
        description: '描述',
        steps: '步骤',
        addStep: '加一步…',
        links: '关联',
        linkFile: '文件',
        linkUrl: '网址',
        linkNode: '节点',
        linkPlaceholder: '绝对路径 / https://… / n_…',
        notes: '进展',
        notePlaceholder: '记一条进展，回车保存',
        addGroup: '新建分类',
        addLeaf: '新建待办',
        promptGroup: '分类名称',
        promptTodo: '待办标题',
        move: '移动到…',
        handoff: '交给新会话',
        children: '子项',
        moveTo: '移动到',
        topLevel: '— 顶层（项目根）',
        moveAction: '移动',
        cancel: '取消',
        loading: '正在读取待办树…',
        detailEmpty: '左侧选一个节点查看详情。',
        confirmDeletePrefix: '删除「',
        confirmDeleteSuffix: '」及其子项？此操作不可撤销。',
        confirmBulkPrefix: '删除选中的 ',
        confirmBulkSuffix: ' 项及其子项？此操作不可撤销。',
        confirmPurgePrefix: '删除全部 ',
        confirmPurgeSuffix: ' 个已完成项？此操作不可撤销。',
        promptChild: '新子项标题',
        promptRoot: '项目根名称（例如 atlas-desk）',
        deletedPrefix: '已删除「',
        deletedSuffix: '」',
      },
      en: {
        panel: 'Issues',
        title: 'Issues',
        openWord: 'open',
        doneWord: 'done',
        search: 'Search…',
        newRoot: 'New project',
        confirm: 'OK',
        cancel: 'Cancel',
        hideDone: 'Hide completed',
        showDone: 'Show completed',
        opacity: 'Opacity',
        moreActions: 'More options',
        resetLayout: 'Reset position and size',
        clearSearch: 'Clear search',
        copySession: 'Copy session id',
        sessionCopied: 'Session id copied',
        linkShort: 'Link',
        analyzeShort: 'Analyze',
        runShort: 'Run',
        contextBadge: 'Context',
        matchBadge: 'Match',
        resize: 'Resize',
        expandRow: 'Expand',
        collapseRow: 'Collapse',
        selectRow: 'Select row',
        autoLinkTitle: 'Auto-link to session on create',
        autoLinkSectionTitle: 'Session linking',
        autoLinkHint: 'New projects, categories or todos created in the panel link to the current session',
        autoLinkNoSession: 'Could not identify the current session for auto-linking',
        select: 'Select',
        exitSelect: 'Exit selection',
        session: 'Session',
        notLinked: 'Not linked',
        linkSession: 'Link current session',
        relinkSession: 'Re-link',
        unlinkSession: 'Unlink',
        runInSession: 'Start in the linked session',
        analyzeInSession: 'Analyze this todo in the linked session',
        analyzeSentPrefix: 'Analysis sent to ',
        analyzeSentSuffix: '',
        linkedPrefix: 'Linked ',
        linkedSuffix: ' node(s)',
        runSentPrefix: 'Sent to ',
        runSentSuffix: '',
        pinHint: 'Pin the window; clicks outside will not close it',
        unpinHint: 'Pinned; click to unpin',
        pinLabel: 'Pin window',
        unpinLabel: 'Unpin',
        close: 'Close',
        selectedPrefix: '',
        selectedSuffix: ' selected',
        markDone: 'Mark done',
        delete: 'Delete',
        purgePrefix: 'Delete completed (',
        purgeSuffix: ')',
        cycleHint: '; click to toggle done',
        deleteBranch: 'Delete this branch',
        noMatch: 'No matching nodes.',
        doneHidden: 'Completed nodes are hidden. Use the eye icon to show them.',
        emptyTree: 'No nodes yet. Start with New project.',
        dropToRoot: 'Drop on blank space to move to the top level',
        overduePrefix: 'Overdue ',
        overdueSuffix: ' days',
        today: 'Today',
        tomorrow: 'Tomorrow',
        status: 'Status',
        priority: 'Priority',
        na: 'N/A',
        none: 'None',
        due: 'Due',
        tags: 'Tags (comma separated)',
        workdir: 'Working directory (project roots)',
        description: 'Description',
        steps: 'Steps',
        addStep: 'Add a step…',
        links: 'Links',
        linkFile: 'File',
        linkUrl: 'URL',
        linkNode: 'Node',
        linkPlaceholder: 'Absolute path / https://… / n_…',
        notes: 'Notes',
        notePlaceholder: 'Add a progress note, Enter to save',
        addGroup: 'New category',
        addLeaf: 'New todo',
        promptGroup: 'Category name',
        promptTodo: 'Todo title',
        move: 'Move to…',
        handoff: 'Hand to a new session',
        children: 'Children',
        moveTo: 'Move to',
        topLevel: '— Top level (project root)',
        moveAction: 'Move',
        cancel: 'Cancel',
        loading: 'Loading the issue tree…',
        detailEmpty: 'Select a node to see its details.',
        confirmDeletePrefix: 'Delete "',
        confirmDeleteSuffix: '" and its descendants? This cannot be undone.',
        confirmBulkPrefix: 'Delete ',
        confirmBulkSuffix: ' selected items and their descendants? This cannot be undone.',
        confirmPurgePrefix: 'Delete all ',
        confirmPurgeSuffix: ' completed items? This cannot be undone.',
        promptChild: 'New child title',
        promptRoot: 'Project root name (for example atlas-desk)',
        deletedPrefix: 'Deleted "',
        deletedSuffix: '"',
      },
    }

    const I18nContext = React.createContext((key) => key)

    function useT() {
      return React.useContext(I18nContext)
    }

    function localize(Component, ctx) {
      function Localized(props) {
        const [, force] = React.useReducer((revision) => revision + 1, 0)
        React.useEffect(() => {
          if (typeof ctx.locale?.subscribe !== 'function') return undefined
          return ctx.locale.subscribe(() => force())
        }, [])
        const t = typeof ctx.locale?.bind === 'function'
          ? ctx.locale.bind(NS)
          : (key) => DICTIONARIES.zh[key] ?? key
        return h(I18nContext.Provider, { value: t }, h(Component, props))
      }
      return Localized
    }

    const AUTO_LINK_STORAGE_KEY = 'issue-tree:autoLink'
    let autoLinkState = (() => {
      try {
        return localStorage.getItem(AUTO_LINK_STORAGE_KEY) === '1'
      } catch {
        return false
      }
    })()
    const autoLinkListeners = new Set()

    function setAutoLinkValue(next) {
      autoLinkState = next === true
      try {
        localStorage.setItem(AUTO_LINK_STORAGE_KEY, autoLinkState ? '1' : '0')
      } catch {
        // Private mode: preference lasts for this module load only.
      }
      autoLinkListeners.forEach((listener) => listener(autoLinkState))
    }

    function useAutoLink() {
      const [value, setValue] = useState(autoLinkState)
      useEffect(() => {
        const listener = (next) => setValue(next)
        autoLinkListeners.add(listener)
        return () => autoLinkListeners.delete(listener)
      }, [])
      return [value, setAutoLinkValue]
    }

    let cachedSwitch = undefined
    function getSwitchControl() {
      if (cachedSwitch !== undefined) return cachedSwitch
      try {
        cachedSwitch = require('@deepseek-ai/dsh-client-ui-primitives')?.Switch ?? null
      } catch {
        cachedSwitch = null
      }
      return cachedSwitch
    }

    function AutoLinkBundleForm({ view }) {
      const t = useT()
      const [checked, setChecked] = useAutoLink()
      if (view !== undefined && view !== 'page') return null
      const SwitchControl = getSwitchControl()

      return h('section', {
        style: { display: 'flex', flexDirection: 'column', minWidth: 0, marginBottom: 16, color: 'var(--dsw-alias-label-primary)' },
      },
      h('div', {
        style: {
          margin: '0 0 10px',
          fontSize: 13,
          lineHeight: '22px',
          fontWeight: 500,
          color: 'var(--dsw-alias-label-primary)',
        },
      }, t('autoLinkSectionTitle')),
      h('div', {
        style: {
          minWidth: 0,
          padding: '0 16px',
          border: '0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2))',
          borderRadius: 'var(--dsw-radius-xl, 12px)',
          background: 'var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1))',
        },
      },
      h('div', {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, padding: '16px 0', borderBottom: 0 },
      },
      h('div', { style: { minWidth: 0 } },
        h('div', { style: { fontSize: 14, lineHeight: '20px' } }, t('autoLinkTitle')),
        h('div', {
          style: { marginTop: 4, color: 'var(--dsw-alias-label-secondary)', fontSize: 12, lineHeight: '18px' },
        }, t('autoLinkHint'))),
      SwitchControl
        ? h(SwitchControl, { checked, onChange: (next) => setChecked(next), label: t('autoLinkTitle') })
        : h('input', {
          type: 'checkbox',
          checked,
          style: { margin: 0, flex: 'none' },
          'aria-label': t('autoLinkTitle'),
          onChange: (event) => setChecked(event.target.checked),
        }))))
    }

    const CSS = [
      '.it-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:13px;}',
      '.it-toolbar{display:flex;align-items:center;gap:8px;flex:none;flex-wrap:wrap;row-gap:6px;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1,#e5e7eb);}',
      '.it-search{flex:1;min-width:80px;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:6px;background:var(--dsw-alias-bg-layer-2,#f6f8fa);color:inherit;font:inherit;}',
      '.it-search:focus{outline:2px solid var(--dsw-alias-brand-primary,#1f6feb);outline-offset:-2px;}',
      '.it-btn{height:28px;padding:0 9px;border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:6px;background:transparent;color:inherit;font:inherit;cursor:pointer;white-space:nowrap;}',
      '.it-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
      '.it-btn.primary{border-color:var(--dsw-alias-brand-primary,#1f6feb);color:var(--dsw-alias-brand-primary,#1f6feb);font-weight:500;}',
      '.it-btn:disabled{opacity:.45;cursor:default;}',
      '.it-icon-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;padding:0;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#57606a);cursor:pointer;}',
      '.it-icon-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,#1f2328);}',
      '.it-icon-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#1f6feb);outline-offset:1px;}',
      '.it-icon-btn.it-pin[aria-pressed="true"]{color:var(--dsw-alias-brand-primary,#1f6feb);}',
      '.it-btn[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-3,#eaeef2);border-color:var(--dsw-alias-border-l2,#d0d7de);}',
      '.it-body{display:flex;flex:1;min-height:0;}',
      '.it-tree{flex:none;display:flex;flex-direction:column;width:340px;min-width:220px;max-width:46%;overflow:hidden;border-inline-end:1px solid var(--dsw-alias-border-l1,#e5e7eb);}',
      '.it-tree-scroll{flex:1;min-height:0;overflow:auto;padding:6px 0 24px;}',
      '.it-detail{flex:1;min-width:0;overflow:auto;padding:14px 18px 32px;}',
      '.it-row{position:relative;display:flex;align-items:center;gap:6px;height:26px;padding-inline:8px;border-radius:5px;cursor:default;white-space:nowrap;}',
      '.it-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.10));}',
      '.it-row[data-selected="true"]{background:var(--dsw-alias-bg-layer-3,#eaeef2);}',
      '.it-chevron{flex:none;width:16px;height:16px;border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#8b949e);cursor:pointer;padding:0;line-height:14px;}',
      '.it-dot{flex:none;width:14px;height:14px;border:0;background:transparent;cursor:pointer;padding:0;font-size:11px;line-height:14px;color:var(--dsw-alias-label-tertiary,#8b949e);}',
      '.it-row-title{overflow:hidden;text-overflow:ellipsis;}',
      '.it-badge{flex:none;font-size:11px;color:var(--dsw-alias-label-tertiary,#8b949e);font-variant-numeric:tabular-nums;}',      '.it-chip{flex:none;font-size:10px;padding:0 5px;border-radius:4px;background:var(--dsw-alias-bg-layer-3,#eaeef2);color:var(--dsw-alias-label-secondary,#57606a);}',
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
      '.it-session{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap;}',
      '.it-session-chip{position:relative;display:inline-flex;align-items:center;flex:1 1 200px;min-width:0;padding:3px 18px 3px 8px;border:1px solid var(--dsw-alias-border-l1,#e5e7eb);border-radius:6px;background:var(--dsw-alias-bg-layer-2,#f6f8fa);}',
      '.it-session-id{font-family:ui-monospace,Consolas,monospace;font-size:11px;opacity:.75;word-break:break-all;min-width:0;}',
      '.it-session-remove{position:absolute;top:1px;right:2px;width:14px;height:14px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary,#8b949e);font:inherit;font-size:11px;line-height:14px;text-align:center;cursor:pointer;}',
      '.it-session-remove:hover{background:rgba(127,127,127,.18);color:var(--dsw-alias-label-primary,#1f2328);}',
      '.it-run{font-size:10px;line-height:1;}',
      '.it-mini-btn{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:22px;padding:0;border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#57606a);cursor:pointer;}',
      '.it-mini-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,#1f2328);}',
      '.it-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:8px 14px;border-radius:8px;background:var(--dsw-alias-bg-layer-3,#30363d);color:var(--dsw-alias-label-primary,#fff);box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:50;}',
      '.it-toast button{border:0;background:transparent;color:var(--dsw-alias-brand-primary,#79c0ff);font:inherit;cursor:pointer;}',
      '.it-modal{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.35);z-index:60;}',
      '.it-modal-card{width:min(560px,90vw);max-height:80vh;overflow:auto;background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:10px;padding:16px;}',
      '@media(max-width:720px){.it-tree{width:100%;max-width:none;border:0;}.it-body{flex-direction:column;}.it-detail{display:none;}.it-body[data-detail="true"] .it-tree{display:none;}.it-body[data-detail="true"] .it-detail{display:block;}}',
      '.it-header-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#57606a);cursor:pointer;}',
      '.it-header-btn:hover,.it-header-btn[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,#1f2328);}',
      '.it-float{position:fixed;display:flex;flex-direction:column;width:min(720px,calc(100vw - 32px));height:min(72vh,640px);background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#d0d7de);border-radius:10px;box-shadow:0 16px 48px rgba(0,0,0,.28);overflow:hidden;z-index:40;}',
      '.it-float .it-root{height:100%;}',
      '.it-float .it-tree{width:250px;}',
      '.it-float .it-detail{padding:10px 14px 20px;}',
      '.it-opacity{flex:none;width:74px;accent-color:var(--dsw-alias-brand-primary,#1f6feb);}',
      '.it-float-resize{position:absolute;right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;z-index:45;touch-action:none;background:linear-gradient(135deg,transparent 46%,var(--dsw-alias-border-l1,#d0d7de) 46%,var(--dsw-alias-border-l1,#d0d7de) 58%,transparent 58%);}',
      '@media(max-width:720px){.it-float{right:8px !important;left:8px;width:auto;height:min(82vh,640px);}}',
      '.it-pin[aria-pressed="true"]{color:var(--dsw-alias-brand-primary,#1f6feb);border-color:var(--dsw-alias-brand-primary,#1f6feb);}',
      '.it-toolbar{position:relative;}',
      '.it-mark{font-weight:700;text-decoration:underline;text-underline-offset:3px;}',
      '.it-del{display:none;}',
      '.it-sel-check{display:none;}',
      '.it-row:hover .it-sel-check,.it-row[data-checked="true"] .it-sel-check,.it-tree[data-multi="true"] .it-sel-check{display:inline-block;}',
      '.it-row:hover .it-del,.it-row:focus-within .it-del,.it-row[data-selected="true"] .it-del{display:inline-block;}',
      '.it-mini-btn.text{width:auto;padding:0 7px;gap:4px;}',
      '.it-toast-inline{position:static;left:auto;bottom:auto;transform:none;box-shadow:none;font-size:12px;padding:6px 10px;margin-bottom:8px;}',
      '.it-float .it-root{background:transparent;}',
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

    function statusColor(status) {
      if (status === 'done') return 'var(--dsw-alias-state-success-primary,#1a7f37)'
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

    function effectivePriority(index, node) {
      if (typeof node.priority === 'string' && node.priority.length > 0) return node.priority
      // A group only shows a priority it set itself; without one it is N/A.
      if (node.kind === 'group' || (index.children.get(node.id) ?? []).length > 0) return null
      // Leaves inherit the nearest ancestor; with nothing set anywhere they are P0.
      let current = node
      const seen = new Set([node.id])
      while (current.parentId !== null) {
        if (seen.has(current.parentId)) break
        seen.add(current.parentId)
        current = index.byId.get(current.parentId)
        if (current === undefined) break
        if (typeof current.priority === 'string' && current.priority.length > 0) return current.priority
      }
      return 'P0'
    }

    function dueLabel(dueAt, t) {
      if (!dueAt) return null
      const date = new Date(dueAt)
      const now = new Date()
      const days = Math.floor((new Date(date.getFullYear(), date.getMonth(), date.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000)
      if (days < 0) return `${t('overduePrefix')}${-days}${t('overdueSuffix')}`
      if (days === 0) return t('today')
      if (days === 1) return t('tomorrow')
      return `${date.getMonth() + 1}-${String(date.getDate()).padStart(2, '0')}`
    }

    function Toolbar({ stats, query, onQuery, onNewRoot, showDone, onToggleDone, selectMode, onToggleSelectMode, chrome }) {
      const t = useT()
      const [menuOpen, setMenuOpen] = useState(false)
      const menuWrapRef = useRef(null)

      useEffect(() => {
        if (!menuOpen) return undefined
        const onDocPointer = (event) => {
          if (!menuWrapRef.current?.contains(event.target)) setMenuOpen(false)
        }
        document.addEventListener('pointerdown', onDocPointer, true)
        return () => document.removeEventListener('pointerdown', onDocPointer, true)
      }, [menuOpen])

      return h(
        'div',
        {
          className: 'it-toolbar',
          style: chrome ? { cursor: 'move' } : undefined,
          onPointerDown: (event) => chrome?.onDragStart?.(event),
        },
        h('span', { className: 'it-badge' }, `${stats.open ?? 0} ${t('openWord')} · ${stats.done ?? 0} ${t('doneWord')}`),
        h('input', {
          className: 'it-search',
          placeholder: t('search'),
          value: query,
          onChange: (event) => onQuery(event.target.value),
        }),
        query.length > 0
          ? h('button', { className: 'it-icon-btn', title: t('clearSearch'), 'aria-label': t('clearSearch'), onClick: () => onQuery('') }, '×')
          : null,
        h('button', {
          className: 'it-icon-btn',
          title: t('newRoot'),
          'aria-label': t('newRoot'),
          onClick: onNewRoot,
        }, h(PlusIcon)),
        h('button', {
          className: 'it-icon-btn',
          'aria-pressed': !showDone,
          title: showDone ? t('hideDone') : t('showDone'),
          'aria-label': showDone ? t('hideDone') : t('showDone'),
          onClick: onToggleDone,
        }, h(EyeIcon, { off: !showDone })),
        chrome
          ? h('div', { ref: menuWrapRef, 'data-menu': 'true', style: { position: 'relative', display: 'flex', flex: 'none' } },
            h('button', {
              className: 'it-icon-btn',
              'aria-expanded': menuOpen,
              title: t('moreActions'),
              'aria-label': t('moreActions'),
              onClick: (event) => { event.stopPropagation(); setMenuOpen((current) => !current) },
            }, '⋯'),
            menuOpen
              ? h('div', {
                style: {
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 6px)',
                  width: 184,
                  padding: 6,
                  border: '1px solid var(--dsw-alias-border-l2)',
                  borderRadius: 8,
                  background: 'var(--dsw-alias-bg-layer-1)',
                  color: 'var(--dsw-alias-label-primary)',
                  boxShadow: '0 6px 20px rgba(0,0,0,.25)',
                  zIndex: 60,
                },
              },
                h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 6, borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
                  h('button', {
                    className: 'it-icon-btn',
                    'aria-pressed': selectMode,
                    style: selectMode ? { background: 'var(--dsw-alias-interactive-bg-hover)' } : undefined,
                    title: selectMode ? t('exitSelect') : t('select'),
                    'aria-label': selectMode ? t('exitSelect') : t('select'),
                    onClick: () => { onToggleSelectMode(); setMenuOpen(false) },
                  }, h(SelectIcon, { active: selectMode })),
                  h('button', {
                    className: 'it-icon-btn it-pin',
                    'aria-pressed': chrome.pinned,
                    title: chrome.pinned ? t('unpinHint') : t('pinHint'),
                    'aria-label': chrome.pinned ? t('unpinLabel') : t('pinLabel'),
                    onClick: chrome.onTogglePin,
                  }, h(PinIcon, { filled: chrome.pinned })),
                  h('button', {
                    className: 'it-icon-btn',
                    title: t('resetLayout'),
                    'aria-label': t('resetLayout'),
                    onClick: () => { chrome.onResetLayout?.(); setMenuOpen(false) },
                  }, h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                    h('path', { d: 'M4 10a8 8 0 1 1 2 6' }),
                    h('path', { d: 'M4 4v6h6' })))),
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, paddingTop: 6 } },
                  h('span', { style: { color: 'var(--dsw-alias-label-secondary)', display: 'inline-flex', flex: 'none' }, title: t('opacity') },
                    h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true },
                      h('circle', { cx: 12, cy: 12, r: 8 }),
                      h('path', { d: 'M12 4a8 8 0 0 1 0 16Z', fill: 'currentColor', stroke: 'none' }))),
                  h('input', {
                    className: 'it-opacity',
                    type: 'range',
                    min: 30,
                    max: 100,
                    step: 1,
                    style: { flex: 1, width: 'auto', minWidth: 0 },
                    value: chrome.opacity ?? 100,
                    title: t('opacity'),
                    'aria-label': t('opacity'),
                    onChange: (event) => chrome.onOpacity?.(Number(event.target.value)),
                  }),
                  h('span', { className: 'it-badge', style: { minWidth: 30, textAlign: 'right' } }, `${chrome.opacity ?? 100}%`)))
              : null)
          : null,
        chrome
          ? h('button', { className: 'it-icon-btn', title: t('close'), 'aria-label': t('close'), onClick: chrome.onClose }, h(CloseIcon))
          : null,
      )
    }

    function highlightText(value, needle) {
      if (!needle) return value
      const lower = value.toLowerCase()
      const parts = []
      let index = 0
      let matchIndex = lower.indexOf(needle, index)
      while (matchIndex !== -1) {
        if (matchIndex > index) parts.push(value.slice(index, matchIndex))
        parts.push(h('mark', { key: `m${matchIndex}`, className: 'it-mark' }, value.slice(matchIndex, matchIndex + needle.length)))
        index = matchIndex + needle.length
        matchIndex = lower.indexOf(needle, index)
      }
      if (index < value.length) parts.push(value.slice(index))
      return parts
    }

    function Row({ node, depth, index, expanded, selected, checked, selectMode, needle, context, onToggleSelect, onToggle, onSelect, onCycle, onDelete, onDragStart, onDropNode }) {
      const t = useT()
      const kids = index.children.get(node.id) ?? []
      const hasKids = kids.length > 0
      const isGroup = node.kind === 'group' || hasKids
      const open = expanded.has(node.id)
      const stats = statsOf(index, node.id)
      const progress = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100)
      const complete = progress === 100
      const priority = effectivePriority(index, node)
      const due = dueLabel(node.dueAt, t)
      return h(
        'div',
        {
          className: 'it-row',
          draggable: !selectMode,
          'data-selected': String(selected),
          'data-checked': String(checked === true),
          'data-archived': String(node.archived === true),
          style: { paddingInlineStart: 8 + Math.min(depth, 5) * 14, opacity: node.archived === true ? 0.55 : 1 },
          onClick: (event) => (selectMode || event.shiftKey ? onToggleSelect(node.id) : onSelect(node.id)),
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
          className: 'it-sel-check',
          checked: checked === true,
          style: { flex: 'none', margin: 0 },
          onPointerDown: (event) => event.stopPropagation(),
          onClick: (event) => event.stopPropagation(),
          onChange: () => onToggleSelect(node.id),
          'aria-label': t('selectRow'),
        }),
        hasKids
          ? h('button', { className: 'it-chevron', onClick: (event) => { event.stopPropagation(); onToggle(node.id) }, 'aria-label': open ? t('collapseRow') : t('expandRow') }, open ? '▾' : '▸')
          : h('span', { className: 'it-chevron' }),
        isGroup
          ? h('span', {
            className: 'it-dot',
            style: { color: complete ? statusColor('done') : statusColor('open'), cursor: 'default' },
            title: `${complete ? t('doneWord') : t('openWord')} ${progress}%`,
          }, complete ? '●' : '○')
          : h(
            'button',
            {
              className: 'it-dot',
              style: { color: complete ? statusColor('done') : statusColor('open') },
              title: `${complete ? t('doneWord') : t('openWord')} ${progress}%${t('cycleHint')}`,
              onClick: (event) => { event.stopPropagation(); onCycle(node) },
            },
            complete ? '●' : '○',
          ),
        h('span', { className: 'it-row-title' }, context ? node.title : highlightText(node.title, needle)),
        isGroup ? h('span', { className: 'it-badge' }, `${progress}%`) : null,
        context ? h('span', { className: 'it-badge' }, t('contextBadge')) : null,
        needle && !context ? h('span', { className: 'it-badge' }, t('matchBadge')) : null,
        due ? h('span', { className: 'it-chip due' }, due) : null,
        priority && priority !== 'P0' ? h('span', { className: 'it-chip' }, priority) : null,
        h('button', {
          className: 'it-dot it-del',
          title: t('deleteBranch'),
          'aria-label': t('deleteBranch'),
          onClick: (event) => { event.stopPropagation(); onDelete(node) },
        }, '✕'),
      )
    }

    function TreeView({ index, roots, expanded, selected, selectedIds, selectMode, query, showDone, onToggle, onSelect, onCycle, onDelete, onDragStart, onDropNode, onToggleSelect }) {
      const t = useT()
      const needle = query.trim().toLowerCase()
      const shown = []

      const matchNode = (node) => {
        const hay = `${node.title} ${node.body ?? ''} ${(node.tags ?? []).join(' ')} ${node.externalRef ?? ''}`.toLowerCase()
        return hay.includes(needle)
      }

      if (needle.length === 0) {
        const walk = (nodes, depth) => {
          for (const node of nodes) {
            if (!showDone && node.status === 'done') continue
            shown.push({ node, depth, context: false })
            const kids = index.children.get(node.id) ?? []
            if (kids.length > 0 && expanded.has(node.id)) walk(kids, depth + 1)
          }
        }
        walk(roots, 0)
      } else {
        const visit = (nodes, depth) => {
          for (const node of nodes) {
            if (!showDone && node.status === 'done') continue
            const selfMatch = matchNode(node)
            const at = shown.length
            const kids = index.children.get(node.id) ?? []
            visit(kids, depth + 1)
            const hasChildMatch = shown.length > at
            if (selfMatch || hasChildMatch) {
              shown.splice(at, 0, { node, depth, context: !selfMatch })
            }
          }
        }
        visit(roots, 0)
      }

      if (shown.length === 0) {
        if (needle.length > 0) return h('div', { className: 'it-empty' }, t('noMatch'))
        if (!showDone && index.byId.size > 0) return h('div', { className: 'it-empty' }, t('doneHidden'))
        return h('div', { className: 'it-empty' }, t('emptyTree'))
      }
      return shown.map(({ node, depth, context }) =>
        h(Row, {
          key: node.id,
          node,
          depth,
          index,
          expanded,
          selected: selected === node.id,
          checked: selectedIds.has(node.id),
          selectMode,
          needle,
          context,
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

    function Section({ title, children }) {
      return h('div', { className: 'it-section' }, h('h4', null, title), children)
    }

    function Detail({ node, index, onPatch, onAddChild, currentSessionId, onLinkSession, onUnlinkSession, onRun, onAnalyze, onCopySession, sessionFeedback }) {
      const t = useT()
      const [title, setTitle] = useState(node.title)
      const [body, setBody] = useState(node.body ?? '')
      const patch = (fields) => onPatch(node.id, fields)
      const stats = statsOf(index, node.id)
      const isLeaf = node.kind !== 'group'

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
        h('div', { className: 'it-rowline' },
          h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, t('status')),
            isLeaf
              ? h('select', { className: 'it-select', value: node.status, onChange: (event) => patch({ status: event.target.value }) },
                ['open', 'done'].map((status) => h('option', { key: status, value: status }, status === 'done' ? t('doneWord') : t('openWord'))))
              : h('div', {
                className: 'it-input',
                'aria-readonly': 'true',
                style: { display: 'flex', alignItems: 'center', opacity: 0.7 },
              }, node.status === 'done' ? t('doneWord') : t('openWord'))),
          h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, t('priority')),
            isLeaf
              ? h('select', {
                className: 'it-select',
                value: effectivePriority(index, node),
                onChange: (event) => patch({ priority: event.target.value }),
              }, ['P0', 'P1', 'P2'].map((value) => h('option', { key: value, value }, value)))
              : h('div', {
                className: 'it-input',
                'aria-readonly': 'true',
                style: { display: 'flex', alignItems: 'center', opacity: 0.7 },
              }, node.priority ?? t('na')))),
        h('div', { className: 'it-field' }, h('span', { className: 'it-label' }, t('session')),
          h('div', { className: 'it-session' },
            h('span', { className: 'it-session-chip', style: { flex: '0 1 auto' }, title: node.sessionId ?? '' },
              h('code', { className: 'it-session-id' }, node.sessionId
                ? (node.sessionId.startsWith('session-') ? `session-…${node.sessionId.slice(-8)}` : `…${node.sessionId.slice(-12)}`)
                : t('notLinked')),
              node.sessionId
                ? h('button', {
                  className: 'it-session-remove',
                  title: t('unlinkSession'),
                  'aria-label': t('unlinkSession'),
                  onClick: (event) => { event.stopPropagation(); onUnlinkSession(node) },
                }, '×')
                : null),
            node.sessionId
              ? h('button', { className: 'it-mini-btn', title: t('copySession'), 'aria-label': t('copySession'), onClick: () => onCopySession(node.sessionId) }, '⧉')
              : null),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
            h('button', {
              className: 'it-mini-btn text',
              title: node.sessionId ? t('relinkSession') : t('linkSession'),
              'aria-label': node.sessionId ? t('relinkSession') : t('linkSession'),
              onClick: () => onLinkSession(node),
            }, h(LinkIcon), t('linkShort')),
            node.sessionId
              ? h('button', {
                className: 'it-mini-btn text',
                title: t('analyzeInSession'),
                'aria-label': t('analyzeInSession'),
                onClick: () => onAnalyze(node),
              }, h(AnalyzeIcon), t('analyzeShort'))
              : null,
            node.sessionId && isLeaf
              ? h('button', { className: 'it-mini-btn text', title: t('runInSession'), 'aria-label': t('runInSession'), onClick: () => onRun(node) }, '▶ ', t('runShort'))
              : null),
          sessionFeedback
            ? h('div', { className: 'it-toast it-toast-inline' }, sessionFeedback)
            : null),
        h('label', { className: 'it-field' }, h('span', { className: 'it-label' }, t('description')),
          h('textarea', {
            className: 'it-textarea',
            style: { minHeight: 220 },
            value: body,
            onChange: (event) => setBody(event.target.value),
            onBlur: () => { if (body !== (node.body ?? '')) patch({ body }) },
          })),
        node.kind === 'group'
          ? h('div', { className: 'it-actions' },
            h('button', { className: 'it-btn', onClick: () => onAddChild(node.id, 'group') }, `＋ ${t('addGroup')}`),
            h('button', { className: 'it-btn', onClick: () => onAddChild(node.id, 'leaf') }, `＋ ${t('addLeaf')}`))
          : null,
      )
    }

    function IssueTreePage({ chrome, currentSessionId }) {
      const t = useT()
      const [data, setData] = useState(null)
      const [error, setError] = useState(null)
      const [selected, setSelected] = useState(null)
      const [selectedIds, setSelectedIds] = useState(new Set())
      const [selectMode, setSelectMode] = useState(false)
      const [expanded, setExpanded] = useState(() => {
        try {
          const saved = JSON.parse(localStorage.getItem('issue-tree:expanded') ?? '[]')
          return new Set(Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [])
        } catch {
          return new Set()
        }
      })
      const [showDone, setShowDone] = useState(() => {
        try {
          return localStorage.getItem('issue-tree:showDone') !== '0'
        } catch {
          return true
        }
      })
      const [query, setQuery] = useState('')
      const [sessionFeedback, setSessionFeedback] = useState({})
      const [autoLink] = useAutoLink()
      const [toast, setToast] = useState(null)
      const [dragging, setDragging] = useState(null)
      const [ask, setAsk] = useState(null)
      const askResolve = useRef(null)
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

      useEffect(() => {
        try {
          localStorage.setItem('issue-tree:showDone', showDone ? '1' : '0')
        } catch {
          // Private mode: the filter simply does not persist.
        }
      }, [showDone])

      useEffect(() => {
        try {
          localStorage.setItem('issue-tree:expanded', JSON.stringify([...expanded]))
        } catch {
          // Private mode: the expanded set simply does not persist.
        }
      }, [expanded])

      const index = useMemo(() => makeIndex(data?.nodes ?? []), [data])
      const roots = useMemo(() => index.children.get(null) ?? [], [index])
      const node = selected !== null ? index.byId.get(selected) ?? null : null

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
        const next = node_.status === 'done' ? 'open' : 'done'
        await act('update', { ref: node_.id, patch: { status: next }, by: 'human' })
      }, [act])

      const removeNode = useCallback(async (node_) => {
        if (!window.confirm(`${t('confirmDeletePrefix')}${node_.title}${t('confirmDeleteSuffix')}`)) return
        const value = await act('remove', { ref: node_.id, by: 'human' })
        if (value === null) return
        setSelected(null)
        setToast({ text: `${t('deletedPrefix')}${node_.title}${t('deletedSuffix')}` })
        if (toastTimer.current !== null) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(null), 8000)
      }, [act])

      const purgeDone = useCallback(async () => {
        const count = data?.stats?.done ?? 0
        if (count === 0) return
        if (!window.confirm(`${t('confirmPurgePrefix')}${count}${t('confirmPurgeSuffix')}`)) return
        await act('removeCompleted', { by: 'human' })
        setSelectedIds(new Set())
        setSelectMode(false)
      }, [act, data])

      const patch = useCallback((id, fields) => act('update', { ref: id, patch: fields, by: 'human' }), [act])

      const toggleSelect = useCallback((id) => {
        setSelectedIds((current) => {
          const next = new Set(current)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }, [])

      const toggleSelectMode = useCallback(() => {
        setSelectMode((current) => !current)
        setSelectedIds(new Set())
      }, [])

      const askTitle = useCallback((label) => new Promise((resolve) => {
        askResolve.current = resolve
        setAsk({ label, value: '' })
      }), [])

      const closeAsk = useCallback((value) => {
        const resolve = askResolve.current
        askResolve.current = null
        setAsk(null)
        if (resolve !== null) resolve(value)
      }, [])

      const maybeAutoLink = useCallback(async (nodeId) => {
        if (!autoLink || !nodeId) return
        if (typeof currentSessionId !== 'string' || currentSessionId.length === 0) {
          setError(t('autoLinkNoSession'))
          return
        }
        await act('linkSession', { ref: nodeId, sessionId: currentSessionId, recursive: true, by: 'human' })
      }, [act, autoLink, currentSessionId, t])

      const addChild = useCallback(async (parentId, kind) => {
        const title = await askTitle(kind === 'group' ? t('promptGroup') : t('promptTodo'))
        if (title === null || title.trim().length === 0) return
        const value = await act('add', { title: title.trim(), parent: parentId, kind, by: 'human' })
        if (value !== null) {
          await maybeAutoLink(value.id)
          setExpanded((current) => new Set(current).add(parentId))
          setSelected(value.id)
        }
      }, [act, askTitle, maybeAutoLink, t])

      const linkSession = useCallback(async (node_) => {
        if (typeof currentSessionId !== 'string' || currentSessionId.length === 0) {
          setError('current session is unavailable')
          return
        }
        const value = await act('linkSession', { ref: node_.id, sessionId: currentSessionId, recursive: true, by: 'human' })
        if (value !== null && value !== undefined) {
          setSessionFeedback((current) => { const next = { ...current }; delete next[node_.id]; return next })
          setToast({ text: `${t('linkedPrefix')}${value.linked}${t('linkedSuffix')}` })
          if (toastTimer.current !== null) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setToast(null), 5000)
        }
      }, [act, currentSessionId, t])

      const unlinkSession = useCallback(async (node_) => {
        await act('linkSession', { ref: node_.id, sessionId: null, recursive: true, by: 'human' })
        setSessionFeedback((current) => {
          const next = { ...current }
          delete next[node_.id]
          return next
        })
      }, [act])

      const copySession = useCallback(async (sessionId) => {
        try {
          await navigator.clipboard.writeText(sessionId)
          setToast({ text: t('sessionCopied') })
          if (toastTimer.current !== null) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setToast(null), 3000)
        } catch (problem) {
          setError(problem.message)
        }
      }, [t])

      const runNode = useCallback(async (node_) => {
        try {
          const value = await rpc('run', { ref: node_.id })
          setSessionFeedback((current) => ({ ...current, [node_.id]: `${t('runSentPrefix')}${value.sessionId}${t('runSentSuffix')}` }))
        } catch (problem) {
          setError(problem.message)
        }
      }, [t])

      const analyzeNode = useCallback(async (node_) => {
        try {
          const value = await rpc('run', { ref: node_.id, mode: 'analyze' })
          setSessionFeedback((current) => ({ ...current, [node_.id]: `${t('analyzeSentPrefix')}${value.sessionId}${t('analyzeSentSuffix')}` }))
        } catch (problem) {
          setError(problem.message)
        }
      }, [t])

      const bulk = useCallback(async (kind) => {
        const ids = [...selectedIds]
        if (ids.length === 0) return
        if (kind === 'done') {
          for (const id of ids) await act('update', { ref: id, patch: { status: 'done' }, by: 'human' })
        } else if (kind === 'delete') {
          if (!window.confirm(`${t('confirmBulkPrefix')}${ids.length}${t('confirmBulkSuffix')}`)) return
          for (const id of ids) await act('remove', { ref: id, by: 'human' })
        }
        setSelectedIds(new Set())
        setSelectMode(false)
      }, [act, selectedIds])

      const onKeyDown = useCallback((event) => {
        if (event.key === 'Escape' && (selectMode || selectedIds.size > 0)) {
          event.stopPropagation()
          setSelectedIds(new Set())
          setSelectMode(false)
          return
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          document.querySelector('.it-search')?.focus()
          return
        }
        const target = event.target
        if (target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
        if (event.key === 'n' && selected === null) {
          event.preventDefault()
          const input = document.querySelector('.it-search')
          input?.focus()
        }
        if (event.key === 'Delete' && node !== null) {
          event.preventDefault()
          removeNode(node)
        }
      }, [act, node, removeNode, selected, selectMode, selectedIds.size])

      if (data === null) {
        return h('div', { className: 'it-root' }, h('div', { className: 'it-empty' }, error ?? t('loading')))
      }

      return h(
        'div',
        { className: 'it-root', onKeyDown },
        h(Toolbar, {
          stats: data.stats ?? {},
          query,
          onQuery: setQuery,
          showDone,
          onToggleDone: () => setShowDone((current) => !current),
          selectMode,
          onToggleSelectMode: toggleSelectMode,
          onNewRoot: async () => {
            const title = await askTitle(t('promptRoot'))
            if (title === null || title.trim().length === 0) return
            const value = await act('add', { title: title.trim(), kind: 'group', by: 'human' })
            if (value !== null) {
              await maybeAutoLink(value.id)
              setSelected(value.id)
            }
          },
          chrome,
        }),
        error !== null ? h('div', { className: 'it-empty', style: { padding: '6px 12px', textAlign: 'start', color: 'var(--dsw-alias-state-error-primary,#cf222e)' } }, error) : null,
        selectedIds.size > 0
          ? h('div', { className: 'it-toolbar' },
            h('span', { className: 'it-label' }, `${t('selectedPrefix')}${selectedIds.size}${t('selectedSuffix')}`),
            h('button', { className: 'it-btn', onClick: () => bulk('done') }, t('markDone')),
            h('button', { className: 'it-btn it-danger', onClick: () => bulk('delete') }, t('delete')),
            (data.stats?.done ?? 0) > 0
              ? h('button', { className: 'it-btn it-danger', onClick: purgeDone }, `${t('purgePrefix')}${data.stats?.done ?? 0}${t('purgeSuffix')}`)
              : null,
            h('button', {
              className: 'it-btn',
              style: { marginLeft: 'auto' },
              title: t('exitSelect'),
              onClick: () => { setSelectedIds(new Set()); setSelectMode(false) },
            }, t('exitSelect')))
          : null,
        h('div', { className: 'it-body', 'data-detail': String(node !== null) },
          h('div', { className: 'it-tree', 'data-multi': selectMode || selectedIds.size > 0 ? 'true' : 'false' },
            h('div', { className: 'it-tree-scroll' },
              h(TreeView, {
                index,
                roots,
                expanded,
                selected,
                query,
                showDone,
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
                selectMode,
                onToggleSelect: toggleSelect,
                onDragStart: setDragging,
                onDropNode: (id, parentId) => act('move', { ref: id, parent: parentId, by: 'human' }),
              }),
              h('div', {
                className: 'it-label',
                style: { padding: '12px', textAlign: 'center', opacity: dragging === null ? 0.45 : 1 },
                onDragOver: (event) => event.preventDefault(),
                onDrop: (event) => {
                  event.preventDefault()
                  const id = event.dataTransfer.getData('text/plain')
                  if (id) act('move', { ref: id, parent: null, by: 'human' })
                },
              }, t('dropToRoot')))),
          node !== null
            ? h('div', { className: 'it-detail' },
              h(Detail, {
                key: node.id,
                node,
                index,
                onPatch: patch,
                onAddChild: addChild,
                currentSessionId,
                onLinkSession: linkSession,
                onUnlinkSession: unlinkSession,
                onRun: runNode,
                onAnalyze: analyzeNode,
                onCopySession: copySession,
                sessionFeedback: sessionFeedback[node.id] ?? null,
              }))
            : h('div', { className: 'it-detail' }, h('div', { className: 'it-empty' }, t('detailEmpty')))),
        ask !== null
          ? h('div', { className: 'it-modal', onClick: () => closeAsk(null) },
            h('div', { className: 'it-modal-card', onClick: (event) => event.stopPropagation() },
              h('div', { className: 'it-label', style: { marginBottom: 8 } }, ask.label),
              h('input', {
                className: 'it-input',
                autoFocus: true,
                value: ask.value,
                onChange: (event) => setAsk({ label: ask.label, value: event.target.value }),
                onKeyDown: (event) => {
                  if (event.key === 'Enter') {
                    const value = ask.value.trim()
                    if (value.length > 0) closeAsk(value)
                  }
                  if (event.key === 'Escape') closeAsk(null)
                },
              }),
              h('div', { className: 'it-actions', style: { marginTop: 12 } },
                h('button', { className: 'it-btn', onClick: () => closeAsk(null) }, t('cancel')),
                h('button', {
                  className: 'it-btn',
                  onClick: () => {
                    const value = ask.value.trim()
                    if (value.length > 0) closeAsk(value)
                  },
                }, t('confirm')))))
          : null,
        toast !== null
          ? h('div', { className: 'it-toast' },
            h('span', null, toast.text),
            h('button', { onClick: () => setToast(null) }, '关闭'))
          : null,
      )
    }

    function IssueTreeLauncher({ sessionId }) {
      const t = useT()
      const [open, setOpen] = useState(false)
      const [pinned, setPinned] = useState(() => {
        try {
          return localStorage.getItem('issue-tree:pinned') === '1'
        } catch {
          return false
        }
      })
      const [pos, setPos] = useState(() => {
        try {
          const saved = JSON.parse(localStorage.getItem('issue-tree:pos') ?? 'null')
          return saved !== null && typeof saved.x === 'number' && typeof saved.y === 'number' ? saved : null
        } catch {
          return null
        }
      })
      const [size, setSize] = useState(() => {
        try {
          const saved = JSON.parse(localStorage.getItem('issue-tree:size') ?? 'null')
          return saved !== null && typeof saved.width === 'number' && typeof saved.height === 'number' ? saved : null
        } catch {
          return null
        }
      })
      const [opacity, setOpacity] = useState(() => {
        try {
          const saved = Number(localStorage.getItem('issue-tree:opacity'))
          return Number.isFinite(saved) && saved >= 30 && saved <= 100 ? saved : 100
        } catch {
          return 100
        }
      })
      const buttonRef = useRef(null)
      const panelRef = useRef(null)

      const clampPosition = (value) => ({
        x: Math.min(Math.max(0, value.x), Math.max(0, window.innerWidth - 240)),
        y: Math.min(Math.max(0, value.y), Math.max(0, window.innerHeight - 120)),
      })

      const defaultPos = () => {
        if (buttonRef.current === null) return { x: Math.max(8, window.innerWidth - 728), y: 48 }
        const rect = buttonRef.current.getBoundingClientRect()
        const width = Math.min(720, window.innerWidth - 32)
        return {
          x: Math.max(8, Math.round(rect.right - width)),
          y: Math.round(rect.bottom + 6),
        }
      }

      const toggle = () => {
        if (!open) {
          if (pos !== null) {
            setPos((current) => (current === null ? current : clampPosition(current)))
          } else {
            setPos(defaultPos())
          }
        }
        setOpen((current) => !current)
      }

      const onResetLayout = () => {
        const nextPos = defaultPos()
        setPos(nextPos)
        setSize(null)
        try {
          localStorage.setItem('issue-tree:pos', JSON.stringify(nextPos))
          localStorage.removeItem('issue-tree:size')
        } catch {
          // Private mode: nothing persisted to reset.
        }
      }

      const persistPosition = (value) => {
        try {
          localStorage.setItem('issue-tree:pos', JSON.stringify(value))
        } catch {
          // Private mode: the position simply does not persist.
        }
      }

      const persistSize = (value) => {
        try {
          localStorage.setItem('issue-tree:size', JSON.stringify(value))
        } catch {
          // Private mode: the size simply does not persist.
        }
      }

      const onDragStart = (event) => {
        if (panelRef.current === null) return
        if (event.target.closest('button,input,select,textarea,a,label,[data-menu]')) return
        const rect = panelRef.current.getBoundingClientRect()
        const start = { px: event.clientX, py: event.clientY, x: rect.left, y: rect.top }
        event.preventDefault()
        const move = (moveEvent) => {
          setPos({
            x: start.x + (moveEvent.clientX - start.px),
            y: start.y + (moveEvent.clientY - start.py),
          })
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          setPos((current) => {
            if (current !== null) persistPosition(current)
            return current
          })
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }

      const onResizeStart = (event) => {
        if (panelRef.current === null) return
        event.preventDefault()
        event.stopPropagation()
        const rect = panelRef.current.getBoundingClientRect()
        const start = { px: event.clientX, py: event.clientY, width: rect.width, height: rect.height }
        const move = (moveEvent) => {
          setSize({
            width: Math.round(Math.max(560, Math.min(window.innerWidth - 16, start.width + (moveEvent.clientX - start.px)))),
            height: Math.round(Math.max(320, Math.min(window.innerHeight - 16, start.height + (moveEvent.clientY - start.py)))),
          })
        }
        const up = () => {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          setSize((current) => {
            if (current !== null) persistSize(current)
            return current
          })
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
      }

      useEffect(() => {
        try {
          localStorage.setItem('issue-tree:pinned', pinned ? '1' : '0')
        } catch {
          // Private mode: the pin simply does not persist.
        }
      }, [pinned])

      useEffect(() => {
        try {
          localStorage.setItem('issue-tree:opacity', String(opacity))
        } catch {
          // Private mode: the opacity simply does not persist.
        }
      }, [opacity])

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
          'aria-label': t('title'),
          title: t('title'),
          onClick: toggle,
        }, h(TreeIcon)),
        open && pos !== null
          ? h('div', {
            ref: panelRef,
            className: 'it-float',
            role: 'dialog',
            'aria-label': '待办树',
            style: {
              top: pos.y,
              left: pos.x,
              width: size?.width,
              height: size?.height,
              background: `color-mix(in srgb, var(--dsw-alias-bg-layer-1, #1e1e21) ${opacity}%, transparent)`,
            },
          },
          h(IssueTreePage, {
            currentSessionId: sessionId,
            chrome: {
              pinned,
              onTogglePin: () => setPinned((current) => !current),
              onClose: () => setOpen(false),
              opacity,
              onOpacity: setOpacity,
              onDragStart,
              onResetLayout,
            },
          }),
          h('div', {
            className: 'it-float-resize',
            title: t('resize'),
            'aria-label': t('resize'),
            onPointerDown: onResizeStart,
          }))
          : null,
      )
    }

    function EyeIcon({ off }) {
      const common = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
      return h('svg', common,
        h('path', { d: 'M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z' }),
        h('circle', { cx: 12, cy: 12, r: 3 }),
        off ? h('path', { d: 'M4 4l16 16' }) : null)
    }

    function SelectIcon({ active }) {
      return h('svg', {
        width: 16,
        height: 16,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 3, fill: active ? 'currentColor' : 'none', opacity: active ? 0.16 : 1 }),
      h('path', { d: 'M8 12.5l2.6 2.6L16.5 9' }))
    }

    function AnalyzeIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        'aria-hidden': true,
      },
      h('circle', { cx: 11, cy: 11, r: 6.5 }),
      h('path', { d: 'M16 16l4.5 4.5' }))
    }

    function LinkIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1 1' }),
      h('path', { d: 'M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1-1' }))
    }

    function TreeIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M6 4v13a3 3 0 0 0 3 3h5' }),
        h('path', { d: 'M6 4h7a3 3 0 0 1 3 3v2' }),
        h('circle', { cx: 6, cy: 4, r: 1.6, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 18, cy: 12, r: 1.6, fill: 'currentColor', stroke: 'none' }))
    }

    function PlusIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M12 5v14' }),
        h('path', { d: 'M5 12h14' }))
    }

    function CloseIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M6 6l12 12' }),
        h('path', { d: 'M18 6L6 18' }))
    }

    function PinIcon({ filled }) {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: filled ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round', strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M9.5 4h5l-1 5.4 3.1 3.1v1.9H7.4v-1.9l3.1-3.1L9.5 4Z' }),
        h('path', { d: 'M12 14.4V20', fill: 'none' }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        try {
          ctx.effect(() => ctx.locale.register(NS, DICTIONARIES))
        } catch (error) {
          console.warn('dsh-issue-tree: locale registration failed', error)
        }

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = 'dsh-issue-tree'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => style.remove()
        })

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: PANEL_ID,
          order: -15,
          locale: NS,
        }, localize(IssueTreeLauncher, ctx)))

        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: 'dsh-issue-tree',
          locale: NS,
        }, localize(AutoLinkBundleForm, ctx)))
      },
    }
  },
})
