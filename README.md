English | [简体中文](README.zh-CN.md)

# dsh-issue-tree

A tree-shaped, global todo and issue register for DeepSeek Harness (dsh).

Any node can have children, to any depth: `shadow-of-playstation / streaming / reconnect`. People and agents read and write the same tree. When an agent says a task is done, the task only moves to *review*; a human confirms it before it becomes *done*.

**Status: P0/P1 core implemented and running** against DeepSeek Harness `0.2.2-rc.5` (desktop profile). Design: [English](docs/DESIGN.en.md) · [中文](docs/DESIGN.md).

## What works today

- **Header entry, floating panel**: a tree icon in the session header (left of the "…" menu) opens a floating card with a tree pane and a detail pane; pin it to keep it open while you click around.
- **Flat view**: every open leaf, grouped overdue → today → this week → later. This is what replaces a flat `issues.md` list.
- **Review gate**: agents can only move a node to *review*; only a human confirms *done*. Parents refuse to close while descendants are open.
- **Whole-branch delete and restore**: 30-day trash, same ids and order on restore.
- **Drag and drop** between rows (drop on a row to make it a child, on blank space to move to the top level), plus a keyboard-accessible "Move to…" dialog.
- **Bulk selection**: check several rows, then complete, tag, archive or delete them together.
- **Hand-off**: one button builds a task brief from the node (path, body, numbered steps) and opens a new session with it.
- **Markdown mirror**: set `mirrorPath` and every write refreshes a readable `issues.md`-shaped copy next to the store.
- **Import from `issues.md`**: paste the file, preview the plan, import. Idempotent by legacy ref (`T-05`, `OQ-11`): an existing ref is updated, never duplicated.
- **Seven agent tools**: `issue_tree_browse`, `issue_tree_get`, `issue_tree_add`, `issue_tree_update`, `issue_tree_move`, `issue_tree_done`, `issue_tree_note`.
- **Markdown export** at `GET /api/issue-tree/export`, and `GET /api/issue-tree/health` for the store state.

## Install

```sh
dsh plugin --profile <profile> add D:/github/dsh-issue-tree
```

Then restart the host and refresh the page. Data lives in `~/.dsh/issue-tree/tree.json`; set `storePath` in `cordis.patch.yml` to put it elsewhere.

## Development

No build step: plain ESM on the host, a single browser module on the client.

```sh
npm test        # node --test: pure functions, store, service, routes, tools
```

A local install is a copy, so after editing host or client files, reinstall the bundle (or copy the files into the profile package) before checking the panel.

## Not built yet

Multi-machine sync (P2), saved views, template trees, dependency edges, and the `turn/end` observer that would close a handed-off node automatically when its session ends cleanly.

## License

MIT
