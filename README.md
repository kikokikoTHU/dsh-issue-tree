English | [简体中文](README.zh-CN.md)

# dsh-issue-tree

A tree-shaped, global todo and issue register for DeepSeek Harness (dsh).

Any node can have children, to any depth: `shadow-of-playstation / streaming / reconnect`. People and agents read and write the same tree. Status is just `open` or `done`; an agent marks work done and a human can reopen it.

**Status: P0/P1 core implemented and running** against DeepSeek Harness `0.2.2-rc.5` (desktop profile). Design: [English](docs/DESIGN.en.md) · [中文](docs/DESIGN.md).

## What works today

- **Header entry, floating panel**: a tree icon in the session header (left of the "…" menu) opens a floating card with a tree pane and a detail pane; pin it to keep it open while you click around. The detail pane is deliberately minimal — title, status, a read-only priority and description. Leaves inherit a priority from their nearest ancestor and fall back to `P0`; groups without their own priority show `N/A`. Every tree row shows its completion percentage, and 100% counts as done. The eye icon hides completed nodes; the visibility choice is remembered, and copy follows the DSH language setting (built-in zh/en).
- **Two states**: `open` and `done`. Marking a parent done is refused while descendants are open, so "done with unfinished children" cannot happen.
- **Delete asks first**: removing a node takes its whole branch and cannot be undone, so the panel confirms and states how many descendants go with it.
- **Drag and drop** between rows (drop on a row to make it a child, on blank space to move to the top level). The detail pane's bottom carries two buttons that add a child node or a leaf node under the open node.
- **Bulk selection**: toggle select mode to reveal row checkboxes, then complete or delete them together; "Delete completed (N)" clears every finished node in one confirmed step.
- **Markdown mirror**: set `mirrorPath` and every write refreshes a readable `issues.md`-shaped copy next to the store.
- **Eight agent tools**: `issue_tree_browse`, `issue_tree_get`, `issue_tree_add`, `issue_tree_add_many` (batch, up to 200 nodes with `parentRef` for same-call parenting), `issue_tree_update`, `issue_tree_move`, `issue_tree_done`, `issue_tree_note`.
- **Markdown export** at `GET /api/issue-tree/export`, and `GET /api/issue-tree/health` for the store state. Markdown goes out, never in.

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

## Rebuilding a legacy list (agent-driven)

There is no importer by design. A legacy `issues.md` is rebuilt by the agent through the same tools a human uses:

1. The agent reads the file with its normal file tool.
2. It creates a project root, then one node per section, then one leaf per item, passing the old number as `externalRef` (`T-01`, `OQ-05`). One `issue_tree_add_many` call can carry the whole batch: `ref` names an item inside the call, `parentRef` parents one item under another.
3. Finished items are created with `status: "done"`; open questions get `tags: ["oq"]` and the conclusion in `body`.
4. Anything that is really a settled decision belongs in `docs/`, not in the tree — leave it out.

This is how the Shadow of PlayStation tree in this workspace was built (53 nodes). With `add_many` the same rebuild is one or two calls instead of four rounds of `add`.

## Not built yet

Multi-machine sync (P2), saved views, template trees, dependency edges, and the `turn/end` observer that would close a handed-off node automatically when its session ends cleanly.

## License

MIT
