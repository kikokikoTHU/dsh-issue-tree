English | [简体中文](README_zh.md)

# dsh-issue-tree

A tree-shaped, global todo register for DeepSeek Harness (dsh).

Categories nest freely (`shadow-of-playstation / streaming / reconnect`), todos are the leaves, and both people and agents read and write the same tree. Progress is computed from the leaves; a category at 100% reads as done.

**Status:** implemented and running against DeepSeek Harness `0.2.2-rc.5`. Design: [English](docs/DESIGN_en.md) · [中文](docs/DESIGN_zh.md).

## How you use it

![Issue tree panel: a category selected, its detail on the right, and the two add buttons at the bottom](docs/screenshots/panel.png)

1. Click the tree icon in the session header (left of the "…" menu).
2. A category's detail has **＋ New category** and **＋ New todo**; a todo has neither.
3. Click a todo's status dot to finish it; its parent's percentage follows.
4. Toggle select mode to reveal checkboxes for bulk **mark done** / **delete** / **delete completed**.
5. The eye icon hides completed nodes; the pin keeps the card open while you click elsewhere.

Select mode puts a checkbox on every row and brings up the bulk bar:

![Select mode: checkboxes on every row and the bulk bar with mark done, delete and delete completed](docs/screenshots/panel-select.png)

> The screenshots are mock previews rendered from [`tools/mock/panel.html`](tools/mock/panel.html), not a live capture.


## What it does

- **Two states only**: `open` and `done`. A category cannot be marked done while descendants are open, so "done with unfinished children" cannot exist; a category's dot is read-only and follows its children.
- **Completion percentage** on every row, computed from leaves; 100% counts as done.
- **Priority P0–P2**: a todo shows its own value, else its nearest ancestor's, else `P0`, and can be set from the detail dropdown; a category shows only its own value (`N/A` when unset) and is read-only.
- **Drag and drop** to reparent; dropping on blank space moves a node to the top level.
- **Bulk actions** behind select mode: mark done, delete, delete every completed item (bottom-up, parents with open work survive).
- **Delete asks first** and is irreversible; agents have no delete tool.
- **Agent tools**: `issue_tree_browse`, `issue_tree_get`, `issue_tree_add`, `issue_tree_add_many` (batch with same-call parenting), `issue_tree_update`, `issue_tree_move`, `issue_tree_done`, `issue_tree_note`.
- **Documents into trees**: hand the agent a document and ask it to build the tree; `issue_tree_add_many` creates a whole category/todo hierarchy in one round.
- **Markdown export** at `GET /api/issue-tree/export`, plus an optional one-way mirror (`mirrorPath`).
- **Copy follows the DSH language setting** (built-in zh/en), and the panel adapts to narrow screens.

## Install

From the GitHub repository:

```sh
dsh plugin --profile <profile> add github:kikokikoTHU/dsh-issue-tree
```

Or from a release tarball:

```sh
dsh plugin --profile <profile> add https://github.com/kikokikoTHU/dsh-issue-tree/releases/download/v0.1.0/dsh-issue-tree-0.1.0.tgz
```

For a local checkout while developing, point `add` at the directory instead.

Then restart the host and refresh the page. Data lives in `~/.dsh/issue-tree/tree.json`; set `storePath` in `cordis.patch.yml` to put it elsewhere.

## Configuration

| Key | Default | Meaning |
|---|---|---|
| `storePath` | `~/.dsh/issue-tree/tree.json` | Store file |
| `mirrorPath` | `""` | Markdown mirror refreshed after each write (read-only) |
| `maxDepth` | `0` | Depth limit; `0` = unlimited |
| `toolGroups` | `all` | `all` / `core` / `none` |
| `guidance` | `true` | Inject the prompt guidance |

## Development

No build step: plain ESM on the host, a single browser module on the client.

```sh
npm test        # node --test: pure functions, store, service, routes, tools
```

Regenerate the README previews (Chrome headless):

```sh
powershell -NoProfile -ExecutionPolicy Bypass -File tools/mock/render.ps1
```

A local install is a copy, so after editing host or client files, reinstall the bundle (or copy the files into the profile package) before checking the panel.

## Documents into trees

There is no importer UI. Instead, hand the agent a document — a Markdown checklist, a meeting note, a backlog — and ask it to turn the document into an issue tree. It reads the document and calls `issue_tree_add_many`, using `externalRef` for any reference numbers and `kind: "group"` for categories. Settled decisions belong in `docs/`, not in the tree.

## Not built yet

Multi-machine sync, cross-project overview, saved views, template trees, dependency edges.

## License

MIT
