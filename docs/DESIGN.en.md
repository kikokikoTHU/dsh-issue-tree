English | [简体中文](DESIGN.md)

# dsh-issue-tree · Design

**What it is:** a cross-session, cross-project **tree-shaped** todo and issue register. People click the tree, agents call tools, and both write the same data. Any node can have children, with no depth limit.

**Status:** P0/P1 core implemented (JSON file store, tree model, eight tools, header floating panel, Markdown mirror). Not implemented: multi-machine sync.

---

## 0. Implementation notes (where this differs from the draft)

Three things changed while building; the reasons are below. Everything else — tree semantics, the state machine, tool boundaries, panel layout — matches the design.

1. **The channel is HTTP routes, not typert.** Typert in a third-party package needs build-time decorators, schema registration and gateway discovery to all line up, which is expensive to verify and outside what the documentation promises. One endpoint, `/api/issue-tree/rpc`, has zero dependencies, and the tools and the panel share the same service. The fence is a required client header plus an `Origin` that must match `Host`, so a cross-site write cannot land.
2. **The store is one JSON file, not a storage domain.** `~/.dsh/issue-tree/tree.json`, configurable through `storePath`. It is readable, backupable, can live on a NAS and travels with you; the price is implementing atomic writes (temp file + rename), a cross-process lock (`.lock`, 5 s timeout → `store-busy`), and corruption fallback (`.bak`).
3. **Sibling order is a number, not a fractional-index string.** Insert by averaging the neighbours and renumber the sibling set when precision runs out; same semantics (a move touches one row), far fewer edge cases to debug.
4. **Two states, no delete tool, and a confirmation before deleting** are as designed: status is only `open` or `done`, deletion happens only in the panel, and a confirmed delete removes the branch for good.

---

## 1. What this solves

A file like `issues.md` works because it is four things at once: a list, a classification, a record for later, and a hand-off note for an agent. It breaks in exactly one place: **the classification is maintained by hand-written `##` headings**. Add a module and you have to decide which section it belongs to; once the list grows it flattens into one long column — the problem `docs/` already solved with directories, but todos have not.

`dsh-global-todo` gets the list and the hand-off right, but its model is **flat**: every item sits in one timeline or workspace, and tags and grouping only approximate structure. Adding a `parentId` to it is not enough — a tree brings a whole set of semantics it does not have: moving, cycles, sibling order, parent completion, and whole-branch delete and restore.

So this plugin does not add a parent-child column; it makes the **tree** the first-class thing and derives four capabilities a flat list cannot offer:

| Only a tree can | What it looks like |
|---|---|
| Grow without restructuring | `shadow-of-playstation / streaming / reconnect`; adding a module changes no structure |
| Compute completion | A parent shows `3/7`; nobody counts by hand |
| Operate on a whole block | Move a module with its descendants; deleting a module asks for confirmation first |
| Inherit context | A project root records its working directory, so new tasks land in the right tree |

**Non-goals:** no Kanban board, no multi-user permissions, no document store (prose stays in `docs/`; nodes hold pointers), no dependency graph in v1, and no import (a legacy list is rebuilt by hand; Markdown is export-only, because two-way sync is a well-known source of data corruption).

---

## 2. Design principles

1. **The tree classifies, tags cut across.** Hierarchy is not the only axis: a tag like `#streaming` must filter across branches without inventing another directory level.
2. **Completion is an action.** Marking `done` is done; there is no intermediate state. The service refuses while descendants are unfinished, so "done but still holding work" cannot exist. A parent never closes itself because its last child closed.
3. **Destructive actions ask first.** Deleting removes a whole branch and cannot be undone, so the panel confirms it and says how many descendants go with it; moves, status changes and edits leave an activity trail.
4. **References are stable.** People use paths (`/pso/streaming/reconnect`), programs use ids (`n_7f3a`), migrations use external refs (`T-05`). Renaming changes the path, never the id.
5. **There is exactly one source of truth.** Data lives in the DSH storage domain; exported files (JSON / Markdown) are **mirrors** for reading and backup, and are never read back.

---

## 3. Data model

One node:

```jsonc
{
  "id": "n_7f3a9c",            // stable, never changes after creation
  "parentId": null,             // null = root (a project)
  "title": "shadow-of-playstation",
  "slug": "pso",                // unique among siblings, used in paths; kept across renames unless edited
  "body": "",                   // Markdown, <= 20k; long prose belongs in docs/, link to it instead
  "status": "open",             // open | done
  "order": "a0V",               // sibling sort key (fractional index)
  "tags": ["project"],
  "priority": "P2",             // P0 / P1 / P2 or null
  "dueAt": null,                // ISO 8601
  "links": [                    // attachments and relations
    { "kind": "file", "value": "D:\\github\\shadow-of-playstation\\docs\\design\\streaming.md" },
    { "kind": "url",  "value": "https://…" },
    { "kind": "node", "value": "n_2b81" }      // points at another node
  ],
  "steps": [{ "text": "reproduce the drop", "done": true }, { "text": "backoff reconnect", "done": false }],
  "notes": [{ "at": "2026-11-28T10:00:00+08:00", "by": "agent", "text": "fixed the FLV writer" }],
  "originDir": "D:\\github\\shadow-of-playstation",   // only meaningful on roots
  "sessionId": null,             // bound after a hand-off
  "externalRef": "T-32",         // optional legacy number you type in; unique
  "createdAt": "…", "updatedAt": "…", "doneAt": null,
  "archived": false,
  "activity": [{ "at": "…", "by": "human", "kind": "moved", "detail": "…" }]   // capped at 50
}
```

Two tables in the storage domain:

- `nodes`: `id → node` (stored flat, children found through `parentId`; the child index lives in memory, not on disk)
- No trash and no undo journal is stored: a delete removes nodes from `nodes`, and the file keeps only nodes, notes and the activity trail.

**Why flat storage instead of nested JSON:** moving a subtree changes one field. A nested structure has to be searched recursively, moved whole, and tends to disagree with its parent's state under concurrent edits. The tree is computed from `parentId` on read; that is O(n), unnoticeable up to ten thousand nodes.

**Why not `children: []`:** two sources of truth (a parent's children and a child's parentId) fight each other on every move and delete. The single truth is `parentId + order`.

---

## 4. Tree semantics (invariants)

These live in `lib/tree.js` as pure functions with their own tests, shared by the host and the tools.

### 4.1 Structure

- `parentId` must point at an existing node or be `null`; otherwise `node-not-found`.
- **No cycles:** in `move(id, newParent)`, `newParent` cannot be `id` or one of its descendants → `cycle`. The check walks the ancestor chain (O(depth)), never the whole tree.
- **Depth:** unlimited by default (`maxDepth: 0`). When a limit is set, `add`/`move` enforce it → `depth-limit`. The UI never assumes a depth.
- **Sibling order:** `(parentId, order)` is unique. New nodes go last by default.

### 4.2 Order keys

Sibling order is a number: a new node goes last at `last + 1`, an insert between two neighbours takes their midpoint, and an insert at the front takes `first - 1`. When two neighbours are closer than `1e-6`, the sibling set is renumbered `1..n`, so repeated inserts never exhaust precision.

- Why not integers: integer inserts need gaps between neighbours, so a few dozen consecutive inserts force a full rewrite.
- Why not the fractional-index strings in the draft: the semantics are the same (an insert touches one row), but numbers have far fewer boundary cases and the renumbering is trivial.

### 4.3 Status

Two states only: `open` and `done`.

- **Done:** any node can be marked done; if it still has unfinished descendants the service refuses (`has-open-children`) and lists up to five offending paths, so "parent done, child open" cannot exist.
- **Reopen:** `done → open` at any time; `doneAt` is cleared.
- **No auto-close:** a parent never closes because its last child closed; the result only suggests closing it, and a human decides.
- **New children:** creating under a `done` parent reopens the parent and records `reopened: new child`.
- **Progress:** `done/total` counts leaves and is computed on read, never stored.

### 4.4 Delete

- `remove(id)` defaults to the **whole branch**: the node and all descendants leave `nodes`, and **cannot be undone**.
- Optional `keepChildren`: delete only this node and promote its children one level (same position).
- The panel confirms before calling and states how many descendants go with it; agents have no delete tool.
- No trash, no undo history: the file keeps only nodes and their activity trail.
- **No agent tool deletes.** Agents can `update` a node to `archived`; deleting is a human action.

### 4.5 Parent when creating a child

Creating under a `done` parent is allowed, but the parent automatically returns to `open` and appends a `reopened: new child` activity entry. Recording a missed child task is more useful than an error, and the status has to stay honest.

---

## 5. References and addressing

Three forms go through one resolver, `resolveRef()`:

| Form | Example | Use |
|---|---|---|
| id | `n_7f3a9c` | Stable references (links, notes, tool results) |
| path | `/pso/streaming/reconnect`, or relative `streaming/reconnect` | Human reading, natural for agents |
| external ref | `T-05`, `OQ-11` | Numbers inherited from `issues.md` |

- Paths match `slug` level by level; case and leading/trailing slashes are ignored, and CJK is allowed in a slug (spaces become `-`).
- Ambiguity (identical sibling slugs, possible only in hand-built data) → `ambiguous-ref`, returning candidate ids and full paths.
- Not found → `node-not-found`, with the three closest matches, so an agent does not keep guessing.

---

## 6. Agent tools

Eight tools, prefixed `issue_tree_`. Deliberately absent: `remove` (destructive), `import` (there is no import at all), and `list_all` (it would blow up the context).

| Tool | Required | Optional | Returns |
|---|---|---|---|
| `issue_tree_browse` | — | `root`, `depth` (1–4, default 1), `status[]`, `query`, `limit` (default 120) | An indented outline; each line carries id, path, status, `done/total`, due date; over the limit it returns `truncated: true` and a narrower-query hint |
| `issue_tree_get` | `ref` | `include` (`body`/`notes`/`steps`/`links`/`activity`/`children`, all by default but capped) | One node in full, plus a summary of its direct children |
| `issue_tree_add` | `title` | `parent`, `body`, `status`, `tags`, `priority`, `dueAt`, `links`, `steps`, `externalRef`, `originDir` | `{ id, path, duplicateOf? }` |
| `issue_tree_add_many` | `items[]` (each with `ref`/`parentRef`/`parent`/`title`/body/status/tags/priority/dueAt/externalRef/originDir) | — | Per-item result: `{ path }` or `{ code, message }`; a bad item is skipped, up to 200 per call |
| `issue_tree_update` | `ref` | Any field except structure (`parent`/`order` only through `move`), `ifUpdatedAt` | The updated node summary |
| `issue_tree_move` | `ref`, `parent` | `before`/`after`/`index` | The new path (descendant paths change too, and are returned with it) |
| `issue_tree_done` | `ref` | `summary` | `done`, or the `has-open-children` error |
| `issue_tree_note` | `ref`, `text` | — | The note count after appending |

Two details for `add`:

- **Without `parent`:** create a top-level project root; give its working directory with `originDir`. An existing root with the same `originDir` is not reused automatically — browse first and decide.
- **Duplicate detection:** under the same parent, a title that is identical after normalization (full-width/half-width, case, punctuation) returns `duplicateOf`. The node is still created but flagged, and the caller decides whether to merge. Nothing is checked across parents, since the same module name under two projects is legitimate.

`add_many` uses `ref` as a batch-local name and `parentRef` to point at another item created in the same call, so a project root, its modules and their tasks land in one round.

The `done` gate: refused while a descendant is unfinished; the `summary` is appended as a progress note, so the panel shows who closed it and when.

### 6.1 System-prompt guidance

Injected through `ctx.systemPrompt.section()`. The rule is to spell out **when not to record**, otherwise the list drowns in noise:

- When starting long work (across sessions, across days, with clear phases), call `browse({ depth: 2 })` first to find an existing root and module; **reuse it, only add when missing**;
- When a turn reveals "waiting for a reply", "next week", or "promised someone", record it under the right module — never create a new project root;
- **Do not record:** things this session finishes in one step, things already done, pure discussion;
- After recording, say in one sentence which path it went to; never restate the body;
- Close finished work through `issue_tree_done` (refused while descendants are open); do not restate the body.

`guidance: false` turns it off for people who just want to chat.

---

## 7. Host implementation

### 7.1 Layout

```
dsh-issue-tree/
  package.json          dsh.bundle.patch + dsh.client
  cordis.patch.yml      inserts one row, id: issue-tree
  index.js              apply(ctx, config) -> service, tools, prompt section
  lib/
    model.js            node validation, state machine, field limits
    tree.js             pure tree ops: insert / move / cycle check / rollup
    order.js            sibling order keys between/after/renumber
    store.js            file store, lock, mirror export
    service.js          IssueTreeService (CRUD, export, mirror)
    tools.js            the eight agent tools
    prompt.js           the system-prompt section
    routes.js           /api/issue-tree/rpc plus health and export
    markdown.js         Markdown export
  client.js             panel (tree + detail)
  locale/{en,zh}.json
  icon.svg
  docs/DETAIL.md        plugin detail page
  test/                 pure functions + store + tool schema
```

### 7.2 Storage

The authoritative data is one JSON file: `~/.dsh/issue-tree/tree.json`, or any absolute path through `storePath` (a repository, a NAS). Its shape is `{ schema: 3, seq, nodes: [], updatedAt }` (a schema-1 `trash` and a schema-2 `undo` field are dropped on read).

- Writes: `tree.json.tmp-<pid>-<time>` → copy the old file to `tree.json.bak` → `rename` over the target. A crash loses at most one uncommitted write.
- Concurrency: an in-process promise chain, plus a cross-process `tree.json.lock` (`wx` create, 15 s stale), failing as `store-busy` after 5 s.
- Corruption: a JSON parse failure falls back to `.bak`, then fails as `store-corrupt` rather than silently emptying the store.
- Versioning: a `schema` mismatch fails loudly; migrations live in `lib/store.js` and export the whole store to `~/.dsh/issue-tree/backup-<version>.json` first.

### 7.3 Host-to-client channel

Three routes on `ctx.webServer`:

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/issue-tree/rpc` | Every read and write: `{op, args}` → `{ok, value}` or `{ok:false, error:{code,message,details}}` |
| GET | `/api/issue-tree/health` | Store location, node count, root count |
| GET | `/api/issue-tree/export` | Markdown export (`?title=`) |

The ops are `snapshot`, `query`, `get`, `add`, `addMany`, `update`, `move`, `done`, `note`, `remove`, `removeCompleted` and `exportMarkdown`. The tools call the same `IssueTreeService` in process, never over HTTP.

Fence: every request must carry `x-issue-tree-client: 1` (a cross-site form cannot set a custom header) and, when present, `Origin` must match `Host`; `OPTIONS` answers 405 so no CORS preflight passes. Change delivery is a 5-second poll plus an immediate refresh after each write — no SSE, because the data is small and polling survives disconnects.

### 7.4 Write path

Every write goes through one `mutate()` in the service:

1. Snapshot the in-memory index, validate (structure, state machine, references, optimistic concurrency via `ifUpdatedAt`)
2. Write each affected row to the domain table (`nodes`) within one transactional unit
3. Update the in-memory index, append `activity` (capped at 50, oldest dropped)
4. `emitChanged()`; if a mirror is configured, schedule a debounced export

Concurrency: serialized within one host process; two hosts on the same domain follow whatever the storage backend guarantees, and the plugin assumes nothing stronger. The UI uses `ifUpdatedAt` for optimistic concurrency; a conflict returns `conflict` and the panel refetches.

---

## 8. Client panel

### 8.1 Mount points (verified available)

- **Entry**: `conversation.session.header.utilities` in the session header (`id: 'issue-tree'`, `order: -15`, left of the "…" overflow menu). It renders a single 16px tree icon button.
- **Panel**: clicking the icon opens a fixed-position floating card below the button (`min(720px, 100vw - 32px)` wide, `min(72vh, 640px)` tall). It takes no sidebar space and registers no `main` page.
- **Pin**: the card's toolbar carries a pin toggle (`aria-pressed`). While pinned, clicking outside does not close it and `Esc` still does; the state is stored in `localStorage` and reused next time. Unpinned, an outside click or `Esc` closes it.
- The delete toast is rendered inside the page; copy goes through `ctx.locale`.

> Why not a `main` page: a todo tree is something to glance at mid-conversation. Taking over the main view would push the session away; the floating card lets you read the tree and change a status without leaving the conversation.

### 8.2 Layout

```
┌ toolbar ─ search / new project / pin / close ──────────────────────────────┐
├ tree (left, resizable) ────────┬ detail (right) ────────────────────────┤
│ ▾ shadow-of-playstation  75%│ streaming / reconnect            [×]    │
│   ▾ streaming             40%│ status [open ▾]  priority N/A         │
│     • reconnect        ● 100% │ description ────────────────────────- │
│     • auto bitrate     ○   0% │                                      │
│   ▸ script recording      0%  │                                      │
│ ▸ other project           0%  │                                      │
└────────────────────────────────┴───────────────────────────────────────┘
```

- **Toolbar**: search field, new project (+ icon), show/hide completed (eye icon, slashed while hiding), select mode (checkbox icon — rows grow checkboxes and a row click toggles selection), pin (pushpin, brand colour when pinned), close (×). The last five are icon buttons with `title` and `aria-label`; the visibility choice is stored in `localStorage`, while select mode is not persisted and clears the selection when exited.
- **Copy**: every label goes through `ctx.locale` with built-in `zh` / `en` dictionaries, so the panel follows the DSH Language setting live; other languages fall back along DSH's chain to `en`.
- **Tree rows:** collapse chevron, status dot (`○` below 100% / `●` at 100%), title, completion percentage, due chip, priority chip. Indent 14px per level; past five levels the indent stops growing and a `⋯3` marker appears instead (hover for the full path), so an eighth level does not squeeze the title into a vertical strip. Progress counts leaves: a node at 100% shows as done even when its `status` is still `open`. **A group's status dot is read-only** (`cursor: default`) — its completion follows the children, and only leaf dots can be clicked to toggle.
- **Tree pane header:** two buttons, "＋ Add child node" and "＋ Add leaf node", acting on the **currently selected node**; with nothing selected they create at the top level. After adding, the parent expands and the new node is selected.
- **Priority rules:** a leaf inherits the nearest ancestor and falls back to `P0`; a leaf is set from the detail dropdown, which offers P0 / P1 / P2 only — the dropdown shows the current effective value, and picking one writes that value explicitly onto the leaf. A group only shows a priority it set itself — otherwise it is `N/A` and read-only.
- **Bulk bar**: appears only while select mode is on and rows are checked — "N selected", "Mark done", "Delete", and (when completed nodes exist) "Delete completed (N)". The last one confirms first, then removes finished leaves bottom-up and keeps parents that still have open work. Leaving select mode clears the selection.
- **Detail:** title, status (on the same row as priority), a priority (**leaf**: a P0 / P1 / P2 dropdown showing the current effective value; **group**: read-only own value or `N/A`) and description, with no action buttons; reparent by drag and drop, delete with the row's ✕ (confirmed). There is no panel entry for adding a child — ask the agent's `issue_tree_add`.
- **Drag and drop:** dropping onto a row makes it a child (lower third of a row = sibling plus reorder); dropping on blank space moves it to the top level. Drag and drop is the only way to reparent in the panel; there is no keyboard equivalent yet.

### 8.3 Keyboard

`↑/↓` move · `←/→` collapse/expand · `Enter` open detail · `n` new child · `⇧N` new sibling · `e` rename · `Space` complete (a human goes straight to `done`) · `m` move · `Delete` delete (with confirmation) · `/` search · `Esc` close detail / clear search.

### 8.4 Empty states and first use

- No roots: list recently opened workspace directories and offer "create as project node" (writes `originDir`).
- Empty node: one row, "add the first child".
- First open: three lines of explanation — "the tree classifies, tags cut across, the list is today".

### 8.5 Mobile

One column with drill-down: list → node → child list plus a detail drawer; crumbbar pinned at the top, back returns one level. 44px touch targets; drag and drop is unavailable, so reparenting needs the desktop panel.

### 8.6 Visual

Only `--dsw-alias-*` theme tokens; spacing, row heights and filter pills copied from comparable host controls (Plugin Manager, the tasks page). No `dsh-client-ui-primitives` import (it changes without notice); native elements styled to match.

---

## 9. Configuration

| Key | Default | Meaning |
|---|---|---|
| `storePath` | `~/.dsh/issue-tree/tree.json` | Store file; may point at a repository or a NAS |
| `maxDepth` | `0` | Depth limit; `0` = unlimited |
| `toolGroups` | `all` | `all` / `core` (browse/get/add/update/note) / `none` |
| `guidance` | `true` | Whether to inject the prompt guidance |
| `mirrorPath` | `""` | Markdown mirror refreshed after every write (read-only, never read back) |

There is no `doneRetentionDays`: completed nodes are kept forever (the traceability `issues.md` needs), and cleaning up is an explicit delete. Keys are read from `cordis.patch.yml`; a user's patch layer survives upgrades.

---

## 10. No import

Legacy lists (`issues.md`) are not brought in by the plugin: there is no `importPreview` / `importApply`, and the parser is gone with them. Why:

- An importer serves exactly one migration, while every later change has to keep two parsing paths and a fixture set alive;
- "Hand-edit the Markdown and import it back" creates two sources of truth — the thing this plugin exists to remove;
- Legacy numbers (`T-05`, `OQ-11`) can still be typed into `externalRef`, for addressing and for cross-checking against the old file.

When a readable copy of the old list is needed, use the export (`exportMarkdown` in §7.3, or `GET /api/issue-tree/export`). Markdown goes out, never in.

---

## 11. No hand-off

The panel no longer has a "hand to a new session" button, and there is no host-side `turn/end` observer. To continue a node's work, paste its path to an agent or say "continue from this node's description" — `issue_tree_get` reads the full node.

Restoring it later would start with a panel button that builds a brief and calls `uiWorkspace.startSession`; the full version would also bind the new session id to the node and subscribe to its turn/end event on the host.

---

## 12. Observability and errors

- A `health()` equivalent: node count, depth distribution, last write, mirror state, registered tool count.
- Error codes: `node-not-found` / `ambiguous-ref` / `cycle` / `depth-limit` / `has-open-children` / `conflict` / `invalid-status` / `invalid-order`. Every one carries a machine-readable `reason` and a readable fallback message shared by the panel and the tools.
- Write failures are never swallowed: the panel shows an inline error with Retry; tools return structured errors instead of throwing strings.

---

## 13. Testing and acceptance

| Layer | Content |
|---|---|
| Pure functions | Fractional index (still ordered and bounded in key length after 10k random inserts), move/cycle, rollup, state machine, ref resolution (ambiguous/missing/case), markdown parser (the real `issues.md` as a fixture) |
| Storage | write-reload consistency, deleted nodes stay gone, schema 1/2 migration (old trash/undo dropped), `ifUpdatedAt` conflict |
| Tools | run all eight schemas through the host's own validator; assert error paths (parent with open children, same name across projects, too deep) |
| UI | preview renders at 390 / 601 / 1280; an eight-level tree does not overflow; keyboard navigation; the keyboard equivalent of drag and drop |
| Acceptance | build a project and a module by hand, complete one item in the tree, have an agent `add` a node and `browse` it back, delete a module only after confirmation and it stays gone |

---

## 14. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| One JSON file admits one writing host | Two machines writing overwrite each other | Single host in P0; `.lock` makes the second writer fail as `store-busy` instead of silently overwriting; multi-machine sync is a P2 decision |
| Deep trees are hard to use | Titles get squeezed past eight levels | Cap the indent, keep a path crumbbar, and rely on search to jump |
| Agents create noise | The list rots | The guidance says what not to record; same-title dedupe; `add` must land under an existing root; bulk complete/delete in the panel |
| The document grows | Slow first paint | No sharding before 10k nodes; truncate lists by depth/page and virtualize the client past 500 rows |
| Polling lag | Another session's write shows up to five seconds later | Refresh immediately after each write, plus a five-second poll; the data is small enough that SSE is not worth it |

---

## 15. Phases

P0 and P1 are in place; the remaining items are listed in the README under "Not built yet".

**P0 (done):** JSON file store and lock, tree model and pure functions, eight tools, the session-header floating panel, drag and drop, bulk actions, delete confirmation.

**P1 (done):** Markdown mirror, mobile layout.

**P2 (not done):** multi-machine sync, cross-project overview, saved views, template trees, dependency edges.
