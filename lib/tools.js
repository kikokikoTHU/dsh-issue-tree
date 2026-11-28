/** The model-facing tools. Deliberately no delete and no import: those are human actions. */

const STATUS_ENUM = ['open', 'done']
const PRIORITY_ENUM = ['P0', 'P1', 'P2']

const refSchema = { type: 'string', description: 'Node id (n_…), path (/project/module/task), or legacy ref (T-05).' }

const linkItems = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      kind: { type: 'string', enum: ['file', 'url', 'node'] },
      value: { type: 'string' },
    },
    required: ['kind', 'value'],
  },
}

const stepItems = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      text: { type: 'string' },
      done: { type: 'boolean' },
    },
    required: ['text'],
  },
}

/** Canonical output is whatever the renderer needs; the schema stays permissive on purpose. */
const permissiveOutput = (render) => ({ schema: { type: 'object', additionalProperties: true }, render })

function text(lines) {
  return [{ type: 'text', text: lines.join('\n') }]
}

function rowLine(row) {
  const mark = row.status === 'done' ? '●' : '○'
  const stats = row.total > 1 ? ` ${row.done}/${row.total}` : ''
  const due = row.dueAt ? ` due ${String(row.dueAt).slice(0, 10)}` : ''
  return `${'  '.repeat(row.depth)}${mark} ${row.path}${stats}${due}`
}

export function createTools(service) {
  const browse = {
    name: 'issue_tree_browse',
    description:
      'List the issue tree as an indented outline. Start here to find an existing project or module before adding nodes.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        root: { type: 'string', description: 'Subtree root: id, path, or legacy ref. Omit for the whole tree.' },
        depth: { type: 'integer', description: 'Levels below each root to expand, 1-4. Default 1.' },
        status: { type: 'array', items: { type: 'string', enum: STATUS_ENUM }, description: 'Only keep these statuses.' },
        query: {
          type: 'string',
          description: 'Case-insensitive substring over title, body, tags and legacy ref. Matching nodes expand their children.',
        },
        limit: { type: 'integer', description: 'Maximum rows, 1-500. Default 120.' },
      },
    },
    output: permissiveOutput((_args, value) => {
      const rows = value.rows ?? []
      if (rows.length === 0) return text(['No nodes match.'])
      const lines = rows.map(rowLine)
      if (value.truncated) lines.push('… truncated; narrow the query or raise limit.')
      return text(lines)
    }),
    execute: (args) => service.query(args).then((value) => ({ rows: value.rows, truncated: value.truncated })),
  }

  const get = {
    name: 'issue_tree_get',
    description: 'Read one node in full: body, steps, links, notes, activity, ancestors and direct children.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ref: refSchema,
        include: {
          type: 'object',
          description: 'Limit the payload: notes/activity false trims them.',
          properties: { notes: { type: 'boolean' }, activity: { type: 'boolean' } },
        },
      },
      required: ['ref'],
    },
    output: permissiveOutput((_args, value) => {
      const node = value.node
      const lines = [`${value.path} — ${node.status}${node.priority ? ` ${node.priority}` : ''}`]
      if (node.body) lines.push('', node.body)
      if (node.steps?.length) lines.push('', 'Steps:', ...node.steps.map((step) => `${step.done ? '[x]' : '[ ]'} ${step.text}`))
      if (node.links?.length) lines.push('', 'Links:', ...node.links.map((link) => `- ${link.kind}: ${link.value}`))
      if (node.notes?.length) lines.push('', 'Notes:', ...node.notes.map((note) => `- ${note.at} ${note.by}: ${note.text}`))
      if (value.children?.length) lines.push('', 'Children:', ...value.children.map((child) => `- ${child.path} (${child.status})`))
      return text(lines)
    }),
    execute: (args) => service.get(args.ref, args.include ?? {}),
  }

  const add = {
    name: 'issue_tree_add',
    description:
      'Add a node under an existing parent. Omit parent to create a project root. The result names a duplicate sibling when one already exists.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        parent: { type: 'string', description: 'Parent id, path or legacy ref. Omit for a new project root.' },
        title: { type: 'string', description: 'Short imperative line.' },
        kind: { type: 'string', enum: ['group', 'leaf'], description: 'group for a node that will hold children, leaf for a task.' },
        body: { type: 'string', description: 'Markdown detail. Long prose belongs in docs/; link to it instead.' },
        status: { type: 'string', enum: STATUS_ENUM },
        tags: { type: 'array', items: { type: 'string' } },
        priority: { type: 'string', enum: PRIORITY_ENUM },
        dueAt: { type: 'string', description: 'ISO date or date-time.' },
        links: linkItems,
        steps: stepItems,
        externalRef: { type: 'string', description: 'Legacy number such as T-05; unique when set.' },
        originDir: { type: 'string', description: 'Absolute working directory this project root belongs to (roots only).' },
      },
      required: ['title'],
    },
    output: permissiveOutput((_args, value) =>
      text([
        `Added ${value.path}.`,
        ...(value.duplicateOf ? [`A sibling with the same title already exists: ${value.duplicateOf.title} (${value.duplicateOf.id}).`] : []),
      ]),
    ),
    execute: (args) => service.add(args, 'agent'),
  }

  const addMany = {
    name: 'issue_tree_add_many',
    description:
      'Create up to 200 nodes in one call. An item may name its parent by an existing path (parent) or by another item\'s ref (parentRef), so a whole project section can be built in one round. A bad item is reported and skipped; the rest still land.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        items: {
          type: 'array',
          description: 'Nodes in creation order. Parents must exist, or be named by an earlier item\'s ref.',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              ref: { type: 'string', description: 'Temporary name for this item, usable as another item\'s parentRef.' },
              parentRef: { type: 'string', description: 'Create under the item whose ref matches.' },
              parent: { type: 'string', description: 'Create under an existing node (id or path).' },
              title: { type: 'string' },
              kind: { type: 'string', enum: ['group', 'leaf'], description: 'group or leaf; defaults to leaf.' },
              body: { type: 'string' },
              status: { type: 'string', enum: STATUS_ENUM },
              tags: { type: 'array', items: { type: 'string' } },
              priority: { type: 'string', enum: PRIORITY_ENUM },
              dueAt: { type: 'string' },
              links: linkItems,
              steps: stepItems,
              externalRef: { type: 'string' },
              originDir: { type: 'string' },
            },
            required: ['title'],
          },
        },
      },
      required: ['items'],
    },
    output: permissiveOutput((_args, value) => {
      const created = (value.items ?? []).filter((item) => item.id !== undefined)
      const failed = (value.items ?? []).filter((item) => item.error !== undefined)
      const lines = [`Created ${created.length} node(s).`]
      for (const item of created.slice(0, 40)) lines.push(`+ ${item.path}`)
      if (created.length > 40) lines.push(`… and ${created.length - 40} more.`)
      if (failed.length > 0) {
        lines.push('', 'Skipped:')
        for (const item of failed) lines.push(`- ${item.ref ?? item.error.message}: ${item.error.message}`)
      }
      return text(lines)
    }),
    execute: (args) => service.addMany(args.items, 'agent'),
  }

  const update = {
    name: 'issue_tree_update',
    description:
      'Change fields on a node. `status` is only open or done; marking a parent done refuses while descendants are open.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ref: refSchema,
        title: { type: 'string' },
        body: { type: 'string' },
        status: { type: 'string', enum: STATUS_ENUM },
        tags: { type: 'array', items: { type: 'string' } },
        priority: { type: 'string', enum: PRIORITY_ENUM },
        dueAt: { type: 'string' },
        links: linkItems,
        steps: stepItems,
        archived: { type: 'boolean' },
        originDir: { type: 'string', description: 'Absolute working directory for a project root.' },
        ifUpdatedAt: { type: 'string', description: 'Optimistic concurrency guard from a previous read.' },
      },
      required: ['ref'],
    },
    output: permissiveOutput((_args, value) =>
      text([
        `${value.path} is now ${value.node.status}.`,
        ...(value.suggestion?.closeParent
          ? [`All children are closed; the parent ${value.suggestion.closeParent.path} can be closed.`]
          : []),
      ]),
    ),
    execute: async (args) => {
      const { ref, ifUpdatedAt, ...patch } = args
      return service.update(ref, patch, { by: 'agent', ifUpdatedAt })
    },
  }

  const move = {
    name: 'issue_tree_move',
    description: 'Reparent a node, optionally placing it before or after a sibling. A node cannot move inside its own subtree.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ref: refSchema,
        parent: { type: 'string', description: 'New parent id or path. Use "" to move to the root.' },
        position: {
          type: 'object',
          description: 'Placement: {before}, {after}, or {index}. Omit to append.',
          properties: { before: { type: 'string' }, after: { type: 'string' }, index: { type: 'integer' } },
        },
      },
      required: ['ref', 'parent'],
    },
    output: permissiveOutput((_args, value) =>
      text([`Moved to ${value.path}.`, ...(value.descendants ?? []).map((child) => `- ${child.path}`)]),
    ),
    execute: (args) => service.move(args.ref, args.parent === '' ? null : args.parent, args.position ?? 'last', { by: 'agent' }),
  }

  const done = {
    name: 'issue_tree_done',
    description:
      'Mark a node done. Refuses while descendants are still open, so close the children first. A done node can be reopened with `issue_tree_update` and `status: "open"`.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ref: refSchema,
        summary: { type: 'string', description: 'What changed, in one or two sentences; appended as a progress note.' },
      },
      required: ['ref'],
    },
    output: permissiveOutput((_args, value) => text([`${value.path} marked done.`])),
    execute: (args) => service.done(args.ref, { by: 'agent', summary: args.summary }),
  }

  const note = {
    name: 'issue_tree_note',
    description:
      'Append a progress note: where you are, what blocks you, what a human must decide. Does not rewrite the description.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: { ref: refSchema, text: { type: 'string' } },
      required: ['ref', 'text'],
    },
    output: permissiveOutput((_args, value) => text([`Note recorded (${value.notes} total).`])),
    execute: (args) => service.note(args.ref, args.text, 'agent'),
  }

  const linkSession = {
    name: 'issue_tree_link_session',
    description:
      'Link a node to a DSH session id (session-<uuid>). Linking a group applies the same session to every descendant; linking again overwrites the old session. Pass an empty sessionId to unlink.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ref: refSchema,
        sessionId: { type: 'string', description: 'DSH session id; empty string unlinks.' },
        recursive: { type: 'boolean', description: 'Groups: apply to every descendant (default true).' },
      },
      required: ['ref', 'sessionId'],
    },
    output: permissiveOutput((args, value) => text([
      args.sessionId === '' ? `Unlinked ${value.linked} node(s).` : `Linked ${value.linked} node(s) to ${value.sessionId}.`,
    ])),
    execute: (args) => service.linkSession(args.ref, args.sessionId === '' ? null : args.sessionId, {
      by: 'agent',
      recursive: args.recursive !== false,
    }),
  }

  const groups = {
    all: [browse, get, add, addMany, update, move, done, note, linkSession],
    core: [browse, get, add, update, note],
    none: [],
  }
  return groups
}
