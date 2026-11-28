English | [简体中文](DESIGN_zh.md)

# dsh-issue-tree · Design

**What it is:** a cross-session, cross-project **tree-shaped** todo and issue register. People click the tree, agents call tools, both write the same data; categories nest freely and todos are the leaves.

**Status:** implemented (store, tree model, eight tools, floating panel, bulk actions, Markdown export). Not implemented: multi-machine sync.

---

## 0. Implementation notes (where this differs from the first draft)

Four things were dropped or replaced while building; the reasons live in the matching sections:

1. **The channel is HTTP routes, not typert.** One endpoint (`/api/issue-tree/rpc`) plus `/health` and `/export`, zero dependencies, the tools and the panel share `IssueTreeService`; the fence is a required client header plus a same-origin check.
2. **The store is one JSON file, not a storage domain.** `~/.dsh/issue-tree/tree.json` (configurable `storePath`), atomic write + cross-process lock + `.bak` fallback.
3. **Two states only, `open` / `done`.** doing / blocked / review / cancelled are gone; completion is an action whose guard is "a parent cannot close while children are open".
4. **No import, no trash/undo, no hand-off.** Legacy lists are rebuilt by the agent through `issue_tree_add_many`; deletion is confirmed and irreversible; to continue a node's work, paste its path to an agent.

Two things were added later: `kind` (category / todo) and a three-level priority P0–P2 (legacy P3 collapses to P2).

---

## 1. What it solves

A hand-written list file works because it is a list, a classification, a record and a hand-off note at once. It breaks in one place: **the classification is maintained by hand-written `##` headings**. Once the list grows it becomes one long column.

This plugin makes the **tree** the first-class thing: categories nest arbitrarily, todos hang under them, and progress is computed from the leaves.

---

## 2. Principles

1. **The tree classifies, tags cut across.** Hierarchy is not the only axis; `tags` filter across branches.
2. **Completion is an action with a guard.** Marking `done` is done; the service refuses while descendants are unfinished, so "done with open children" cannot exist.
3. **Destructive actions ask first.** Deleting removes a branch for good, so the panel confirms and states how many descendants go with it; agents have no delete tool.
4. **References are stable.** People use paths, programs use ids, migrations use `externalRef`; renaming never changes the id.
5. **One source of truth.** A single JSON file; Markdown is export only (`mirrorPath` is an optional one-way mirror).

---

## 3. Data model

One node:

```jsonc
{
  "id": "n_7f3a9c",            // stable
  "parentId": null,            // null = top level
  "title": "atlas-desk",
  "kind": "group",             // group holds children; leaf is a todo
  "slug": "pso",               // unique among siblings, used by paths
  "body": "",                  // Markdown, <= 20k
  "status": "open",            // open | done
  "order": 1,                  // sibling order (number)
  "tags": [],
  "priority": null,            // P0 | P1 | P2 | null
  "dueAt": null,               // ISO 8601
  "links": [{ "kind": "file", "value": "D:\\…\\docs\\design\\streaming.md" }],
  "steps": [{ "text": "reproduce", "done": true }],
  "notes": [{ "at": "…", "by": "agent", "text": "found the blocked writer" }],
  "originDir": "D:\\github\\atlas-desk",   // meaningful on roots
  "sessionId": null,
  "externalRef": "T-32",       // legacy number; unique
  "archived": false,
  "createdAt": "…", "updatedAt": "…", "doneAt": null,
  "activity": [{ "at": "…", "by": "human", "kind": "created", "detail": "" }]   // capped at 50
}
```

Document shape: `{ schema: 5, nodes: [], updatedAt }`.

---

## 4. Tree semantics

### 4.1 Structure

- `parentId` must point at an existing node or be `null`; otherwise `tree-corrupt`.
- **No cycles**: a move target cannot be the node or its descendant → `cycle`.
- **Depth**: unlimited by default (`maxDepth: 0`); `add` / `move` enforce a configured limit.
- **Sibling order**: numbers; append at `last + 1`, insert at the midpoint; a gap below `1e-6` renumbers the sibling set.

### 4.2 Kind: category and todo

- `kind: "group"` (category): can hold children; its detail carries "＋ New category" and "＋ New todo"; its tree status dot is read-only.
- `kind: "leaf"` (todo): no add buttons; its status dot toggles done.
- Adding a child under a leaf (agent or drag) upgrades it to `group`.
- Legacy nodes without `kind`: children → group, otherwise leaf.

### 4.3 Status

Only `open` and `done`.

- **Done**: any node can be marked done; the service refuses while descendants are unfinished (`has-open-children`, listing up to five paths).
- **Reopen**: `done → open` at any time; `doneAt` is cleared.
- **Auto-close**: when the last descendant closes, the server marks the ancestor chain `done` (`auto-completed`); reopening any descendant reopens that chain (`auto-reopened`).
- **Progress**: `done leaves / all leaves`, rendered as a percentage; at 100% the `status` is already `done`.
- **New children**: creating under a `done` parent reopens it and records `reopened: new child`.

### 4.4 Priority

- The service accepts `P0` / `P1` / `P2`; legacy `P3` becomes `P2` on read.
- **Category**: shows only its own value, otherwise `N/A`; read-only in the panel.
- **Todo**: own value, else the nearest ancestor, else `P0`; the panel dropdown offers P0/P1/P2 and shows the effective value — picking one writes it explicitly onto the todo.

### 4.5 Delete

- `remove(id)` defaults to the **whole branch** and is **irreversible**.
- Optional `keepChildren`: delete only this node, promoting its children one level.
- The panel confirms first and states how many descendants go with it; agents have no delete tool.

---

## 5. References and addressing

`resolveRef()` accepts:

| Form | Example | Use |
|---|---|---|
| id | `n_7f3a9c` | stable reference |
| path | `/pso/streaming/reconnect` | human reading, natural for agents |
| external ref | `T-05`, `OQ-11` | numbers inherited from the old list |

Paths match `slug` level by level, case-insensitively; ambiguity or a miss returns candidates.

---

## 6. Agent tools

Eight tools, `issue_tree_` prefix. **No delete, no import.**

| Tool | Required | Optional | Behavior |
|---|---|---|---|
| `issue_tree_browse` | — | `root`, `depth` (1–4), `status[]`, `query`, `limit` | Indented outline with id, path, status, `done/total`, due |
| `issue_tree_get` | `ref` | `include` | One node in full, plus ancestors and direct children |
| `issue_tree_add` | `title` | `parent`, `kind`, `body`, `status`, `tags`, `priority`, `dueAt`, `links`, `steps`, `externalRef`, `originDir` | Creates; same-title siblings return `duplicateOf` |
| `issue_tree_add_many` | `items[]` | per item `ref`/`parentRef`/`parent`/`kind`/… | Batch create; a bad item is skipped |
| `issue_tree_update` | `ref` | any field (`status` open/done only), `ifUpdatedAt` | Updates; refuses done while children are open |
| `issue_tree_move` | `ref`, `parent` | `position` (before/after/index) | Reparents; refuses moving into its own subtree |
| `issue_tree_done` | `ref` | `summary` | Marks done; `summary` becomes a note; refuses open children |
| `issue_tree_note` | `ref`, `text` | — | Appends a progress note |
| `issue_tree_link_session` | `ref`, `sessionId` | `recursive` | Links to a DSH session; a category links its descendants, an empty `sessionId` unlinks |

In `add_many`, `ref` is a batch-local name and `parentRef` points at another item in the same call, so a category, its subcategories and their todos land in one round.

### 6.1 System-prompt guidance

Injected through `ctx.systemPrompt.section()`, focused on **when not to record**: cross-session / cross-day / waiting-on-reply work is recorded; one-step work, finished work and discussion are not; browse before adding; close finished work through `issue_tree_done`.

---

## 7. Host implementation

### 7.1 Layout

```
dsh-issue-tree/
  package.json          dsh.bundle.patch + dsh.client
  cordis.patch.yml      inserts one row, id: issue-tree
  index.js              apply(ctx, config) -> service, tools, prompt, routes
  lib/
    model.js            node validation, status machine, field limits
    tree.js             pure tree ops: insert / move / cycle check / rollup / paths
    order.js            sibling order keys between/after/renumber
    store.js            file store, lock, migrations, mirror
    service.js          IssueTreeService (CRUD, export, removeCompleted)
    tools.js            the eight agent tools
    prompt.js           the system-prompt section
    routes.js           /api/issue-tree/rpc, /health, /export
    markdown.js         Markdown export
  client.js             panel (tree + detail + bulk)
  locale/{en,zh}.json   plugin metadata
  icon.svg
  docs/DETAIL_en.md     plugin detail page
  test/                 pure functions + store + tools + routes
```

### 7.2 Storage

- File: `~/.dsh/issue-tree/tree.json` (`storePath` overrides).
- Write: temp file → `.bak` backup → `rename`; an in-process chain plus a cross-process `tree.json.lock` (5 s timeout → `store-busy`).
- Corruption: fall back to `.bak`, then fail as `store-corrupt`.
- Migration: schemas 1–5 load and normalize to the current schema 5 (statuses and priorities fold to the current rules, a missing `kind` is inferred from children).

### 7.3 Host-to-client channel

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/issue-tree/rpc` | `{op, args}` → `{ok, value}` / `{ok:false, error}` |
| GET | `/api/issue-tree/health` | Store location, node count, mirror state |
| GET | `/api/issue-tree/export` | Markdown export |

Ops: `snapshot`, `query`, `get`, `add`, `addMany`, `update`, `move`, `done`, `note`, `linkSession`, `remove`, `removeCompleted`, `exportMarkdown`, plus `run` for sending a todo into its linked session. Tools call the service in process.

Fence: every request must carry `x-issue-tree-client: 1`, `Origin` (when present) must match `Host`, `OPTIONS` answers 405. Changes use "refresh after write + 5 s poll", no SSE.

---

## 8. Client panel

### 8.1 Entry and container

- **Entry**: `conversation.session.header.utilities` (`order: -15`, left of the "…" menu), a single 16px tree icon.
- **Panel**: a fixed floating card below the icon (`min(720px, 100vw-32px)` wide, `min(72vh, 640px)` tall); no sidebar space, no `main` page.
- **Pin**: a pushpin toggle; pinned, clicking outside keeps it open and `Esc` still closes; stored in `localStorage` (`issue-tree:pinned`).
- The two README previews are rendered from `tools/mock/panel.html` via `tools/mock/render.ps1`; they are mockups, not live captures.

### 8.2 Toolbar

Left to right: stats (`N open · M done`), search (`Search…`), + (new project/root), eye (show/hide completed), select mode, pin, ×.

- The eye preference is stored in `localStorage` (`issue-tree:showDone`); while hiding, `done` nodes and their children are not rendered, while parent percentages still count all leaves.
- Select mode is not persisted; entering and leaving both clear the selection.

### 8.3 Tree rows

`checkbox (select mode only) · chevron · status dot · title · completion % · due chip · priority chip · ✕`

- Status dot: `●` at 100% / `○` below; **category (group) is read-only**, a todo (leaf) toggles open/done.
- Completion is computed from leaves; 100% renders as done even when `status` is open.
- Priority chip: a category shows only its own value (hidden when unset); a todo shows the effective value (own → ancestor → P0).
- Drag and drop: drop on a row = make it a child; drop on blank space = move to the top level. Select mode disables dragging and makes a row click toggle the checkbox.

### 8.4 Detail

`title · path line · status (same row as priority) · priority · session · description`

- Priority: a todo gets a P0/P1/P2 dropdown (showing the effective value; picking one writes it explicitly); a category shows its own value or `N/A`, read-only.
- Session: link current session / re-link / unlink; a category applies this recursively to every descendant. A linked todo shows ▶ at the end of the row: it sends "start working on this todo" into the linked session — `ctx.agents.get(sessionId)` with a live agent goes straight to `followup`, otherwise `ctx.agents.resume({ resumeSessionId })` brings the session up in the background first, so **the session never has to be open in the UI**; a failed resume reports `session-resume-failed`.
- Only categories carry "＋ New category" and "＋ New todo" at the bottom; todos have neither.
- After adding, the parent expands and the new node is selected.

### 8.5 Bulk bar

Appears only with select mode on and at least one row checked: `N selected`, `Mark done`, `Delete`, plus `Delete completed (N)` when completed nodes exist.

- Bulk delete and delete-completed both confirm first; delete-completed removes finished leaves bottom-up and keeps parents that still have open work.

### 8.6 Copy and language

All copy goes through `ctx.locale` with built-in `zh` / `en` dictionaries and follows the DSH Language setting live (`locale.subscribe` triggers a re-render); other languages fall back to `en`.

### 8.7 Keyboard

- `Delete`: delete the selected node (with confirmation).
- `n`: focus the search box when nothing is selected.
- Everything else (create, move, toggle) is mouse/touch driven.

### 8.8 Narrow screens

At ≤720px the panel becomes a single column: the tree hides while a node's detail is open, and the detail hides while browsing the tree; controls keep 44px touch targets.

---

## 9. Configuration

| Key | Default | Meaning |
|---|---|---|
| `storePath` | `~/.dsh/issue-tree/tree.json` | Store file |
| `mirrorPath` | `""` | Markdown mirror refreshed after each write (read-only) |
| `maxDepth` | `0` | Depth limit; `0` = unlimited |
| `toolGroups` | `all` | `all` / `core` / `none` |
| `guidance` | `true` | Inject the prompt guidance |

---

## 10. No import

There is no `importPreview` / `importApply`; the parser is gone. Legacy lists are rebuilt by an agent reading the file and calling `issue_tree_add_many`, with old numbers in `externalRef`; Markdown is export-only.

---

## 11. No hand-off

The panel has no "hand to a new session" button and there is no host-side `turn/end` observer. To continue a node's work, paste its path to an agent or say "continue from this node's description" — `issue_tree_get` reads the full node.

---

## 12. Errors and observability

- Error codes: `node-not-found` / `ambiguous-ref` / `cycle` / `depth-limit` / `has-open-children` / `conflict` / `invalid-status` / `invalid-order` / `store-busy` / `store-corrupt`.
- `health()`: file path, node count, bytes, updatedAt, mirror path and the last mirror error.

---

## 13. Testing and acceptance

- 17 `node:test` cases: pure functions (slug, order, tree, paths, rollup), store and migration, status and parent guard, remove/removeCompleted, addMany, session linking (recursive and unlink), mirror, route fence, tools and routes sharing one service.
- Acceptance: build a category and a todo by hand, complete a todo and watch the parent percentage, confirm a category's dot is read-only, confirm only categories show the add buttons, bulk complete/delete, delete completed.

---

## 14. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| One file admits one writing host | Two machines overwrite each other | `.lock` makes the second writer fail as `store-busy`; sync is a P2 decision |
| Deep trees are hard to use | Titles squeezed past eight levels | Cap the indent, show the path, rely on search |
| Agents create noise | The list rots | The guidance says what not to record; same-title dedupe; bulk delete |
| The document grows | Slow first paint | No sharding before 10k nodes; truncate by depth/count |

---

## 15. Phases

**Done:** file store and migrations, tree model, eight tools, floating panel (pin / hide completed / select mode / bulk), category and todo kinds, three-level priority with inheritance, Markdown export and mirror, zh/en copy, mobile layout.

**Not done:** multi-machine sync, cross-project overview, saved views, template trees, dependency edges, hand-off.
