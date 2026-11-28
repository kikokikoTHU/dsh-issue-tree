English | [简体中文](README.zh-CN.md)

# dsh-issue-tree

A tree-shaped, global todo and issue register for DeepSeek Harness (dsh).

Any node can have children, to any depth: `shadow-of-playstation / streaming / reconnect`. People and agents read and write the same tree. When an agent says a task is done, the task only moves to review; a human confirms it before it becomes done.

**Status: design stage, not implemented yet.** Read the [English design document](docs/DESIGN.en.md), or the [Chinese original](docs/DESIGN.md).

## How it differs from a flat todo list

| | Flat list | dsh-issue-tree |
|---|---|---|
| Grouping | Kept alive by hand-written `##` headings | A tree; adding a module changes no structure |
| Progress | Counted by hand | Parents show `3/7`, computed rather than stored |
| Bulk operations | One row at a time | Move, delete and restore whole subtrees |
| Who closes a task | Whatever the agent writes | Agents stop at `review`; a human confirms `done` |
| Addressing | Line numbers | id, path, or a legacy ref (`T-05`, `OQ-11`) |

## Roadmap

- **P0** — storage, tree model, six agent tools, main panel (tree + detail + create/rename/status/move + keyboard), flat "today" list, import from `issues.md`
- **P1** — drag and drop, bulk actions, undo, the review flow, handing a node to a session, Markdown mirror, mobile layout
- **P2** — multi-machine sync, cross-project overview, saved views, template trees, dependency edges

## License

MIT
