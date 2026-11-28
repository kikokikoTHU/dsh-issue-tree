English | [简体中文](DESIGN.md)

# dsh-issue-tree · Design

**What it is:** a cross-session, cross-project **tree-shaped** todo and issue register. People click the tree, agents call tools, and both write the same data. Any node can have children, with no depth limit.

**Status:** P0/P1 core implemented (JSON file store, tree model, eight tools, header floating panel, undo, Markdown mirror). Not implemented: the hand-off auto-close observer, multi-machine sync.

---

## 0. Implementation notes (where this differs from the draft)

Three things changed while building; the reasons are below. Everything else — tree semantics, the state machine, tool boundaries, panel layout — matches the design.

1. **The channel is HTTP routes, not typert.** Typert in a third-party package needs build-time decorators, schema registration and gateway discovery to all line up, which is expensive to verify and outside what the documentation promises. One endpoint, `/api/issue-tree/rpc`, has zero dependencies, and the tools and the panel share the same service. The fence is a required client header plus an `Origin` that must match `Host`, so a cross-site write cannot land.
2. **The store is one JSON file, not a storage domain.** `~/.dsh/issue-tree/tree.json`, configurable through `storePath`. It is readable, backupable, can live on a NAS and travels with you; the price is implementing atomic writes (temp file + rename), a cross-process lock (`.lock`, 5 s timeout → `store-busy`), and corruption fallback (`.bak`).
3. **Sibling order is a number, not a fractional-index string.** Insert by averaging the neighbours and renumber the sibling set when precision runs out; same semantics (a move touches one row), far fewer edge cases to debug.
4. **Review gate, undo and no delete tool** are as designed: an agent stops at `review`, deletion happens only in the panel, and a deleted branch can be brought back with undo (the last ten operations are kept).

---

## 1. What this solves

A file like `issues.md` works because it is four things at once: a list, a classification, a record for later, and a hand-off note for an agent. It breaks in exactly one place: **the classification is maintained by hand-written `##` headings**. Add a module and you have to decide which section it belongs to; once the list grows it flattens into one long column — the problem `docs/` already solved with directories, but todos have not.

`dsh-global-todo` gets the list and the hand-off right, but its model is **flat**: every item sits in one timeline or workspace, and tags and grouping only approximate structure. Adding a `parentId` to it is not enough — a tree brings a whole set of semantics it does not have: moving, cycles, sibling order, parent completion, and whole-branch delete and restore.

So this plugin does not add a parent-child column; it makes the **tree** the first-class thing and derives four capabilities a flat list cannot offer:

| Only a tree can | What it looks like |
|---|---|
| Grow without restructuring | `shadow-of-playstation / streaming / reconnect`; adding a module changes no structure |
| Compute completion | A parent shows `3/7`; nobody counts by hand |
| Operate on a whole block | Move a module with its descendants; delete one and restore it whole |
| Inherit context | A project root records its working directory, so new tasks land in the right tree |

**Non-goals:** no Kanban board, no multi-user permissions, no document store (prose stays in `docs/`; nodes hold pointers), no dependency graph in v1, and no import (a legacy list is rebuilt by hand; Markdown is export-only, because two-way sync is a well-known source of data corruption).

---

## 2. Design principles

1. **The tree classifies, tags cut across, views show today.** Hierarchy is not the only axis: a tag like `#streaming` must filter across branches, and a flat "all open leaves" view must be able to replace the main list in `issues.md`.
2. **Completion has an owner.** An agent saying "done" is only a claim; the node moves to `review`. A human confirms it into `done`. A parent never closes itself because its last child closed.
3. **Destructive actions are reversible.** Deleting removes a whole branch, but the branch stays in the undo history (the last ten operations); moves, status changes and edits record their inverse too, and `Ctrl+Z` or the panel button steps back one entry at a time.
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
  "status": "open",             // open | doing | blocked | review | done | cancelled
  "order": "a0V",               // sibling sort key (fractional index)
  "tags": ["project"],
  "priority": "P2",             // P0..P3 or null; once a human edits it, source:human and rules stop overriding
  "dueAt": null,                // ISO 8601
  "links": [                    // attachments and relations
    { "kind": "file", "value": "D:\\github\\shadow-of-playstation\\docs\\design\\streaming.md" },
    { "kind": "url",  "value": "https://…" },
    { "kind": "node", "value": "n_2b81" }      // points at another node
  ],
  "steps": [{ "text": "reproduce the drop", "done": true }, { "text": "backoff reconnect", "done": false }],
  "notes": [{ "at": "2026-11-28T10:00:00+08:00", "by": "agent", "text": "blocked in the FLV writer" }],
  "review": { "pending": true, "by": "agent", "summary": "…", "at": "…" },
  "originDir": "D:\\github\\shadow-of-playstation",   // only meaningful on roots
  "sessionId": null,             // bound after a hand-off
  "externalRef": "T-32",         // optional legacy number you type in; unique
  "createdAt": "…", "updatedAt": "…", "doneAt": null, "cancelledAt": null,
  "archived": false,
  "activity": [{ "at": "…", "by": "human", "kind": "moved", "detail": "…" }]   // capped at 50
}
```

Two tables in the storage domain:

- `nodes`: `id → node` (stored flat, children found through `parentId`; the child index lives in memory, not on disk)
- `undo`: `[{ id, at, by, kind, title, inverse }]`, at most ten entries; `inverse` is the reversal (`fields`/`moveBack`/`remove`/`restore`/`restoreWithChildren`)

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

### 4.3 Status and completion

State machine:

| From | To | Who | Rule |
|---|---|---|---|
| `open` | `doing` | human / agent | Several `doing` siblings are allowed (parallel work) |
| `open`/`doing` | `blocked` | human / agent | Requires `blockSummary` (waiting on whom, for what) |
| `open`/`doing`/`blocked` | `review` | agent | The agent claims completion; writes `review.pending` + `summary` |
| `review` | `done` | human | Confirms; records `doneAt`, clears `review` |
| `review` | `doing` | human | Sends it back, clears `review`, appends a `reopened` activity entry |
| `done` | `open` | human / agent | Reopen; descendants are untouched |
| any | `cancelled` | human | Records `cancelledAt`; reversible |

**Parent completion:** requires no `open`/`doing`/`blocked`/`review` anywhere in the subtree. Otherwise `has-open-children`, and the error lists the offending paths and counts (at most five), with no silent cascade.
**When the last child closes:** depending on `autoCloseParents` (default `prompt`), the panel asks "all done — close the parent?"; on the agent side the parent is only *suggested* in the tool result, never changed. **Nothing ever closes itself**, because "this module is finished" is a human judgement.

**Progress:** `rollup(node)` counts leaves. `done/total`; cancelled leaves count in the denominator but not in `done` (shown as `3/7 · 1 cancelled`). It is rendered on the parent row and never stored.

### 4.4 Delete and undo

- `remove(id)` defaults to the **whole branch**: the node and all descendants leave `nodes`, and the branch snapshot goes into the undo history.
- Optional `keepChildren`: delete only this node and promote its children one level (same position); its inverse puts them back under the old parent.
- **Undo**: `undo()` pops the newest entry and applies its inverse — a delete restores the branch (same ids, same `order`), an edit restores the field snapshot, a move restores the old `parentId`/`order`, and an add removes the node it created (refused as `undo-conflict` if it gained children since).
- At most ten entries (`undoLimit`); the oldest is dropped. There is no trash and no retention window, just this rolling history.
- **No agent tool deletes.** Agents can set `cancelled` or `archived` through `update`; deleting is a human action.

### 4.5 Parent when creating a child

Creating under a `done`/`cancelled` parent is allowed, but the parent automatically returns to `open` and appends a `reopened: new child` activity entry. Recording a missed child task is more useful than an error, and the status has to stay honest.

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
| `issue_tree_browse` | — | `root`, `depth` (1–4, default 1), `status[]`, `query`, `limit` (default 120), `flat` | An indented outline; each line carries id, path, status, `done/total`, due date; over the limit it returns `truncated: true` and a narrower-query hint |
| `issue_tree_get` | `ref` | `include` (`body`/`notes`/`steps`/`links`/`activity`/`children`, all by default but capped) | One node in full, plus a summary of its direct children |
| `issue_tree_add` | `title` | `parent`, `body`, `status`, `tags`, `priority`, `dueAt`, `links`, `steps`, `externalRef`, `originDir` | `{ id, path, duplicateOf? }` |
| `issue_tree_add_many` | `items[]` (each with `ref`/`parentRef`/`parent`/`title`/body/status/tags/priority/dueAt/externalRef/originDir) | — | Per-item result: `{ path }` or `{ code, message }`; a bad item is skipped, up to 200 per call |
| `issue_tree_update` | `ref` | Any field except structure (`parent`/`order` only through `move`), `ifUpdatedAt` | The updated node summary |
| `issue_tree_move` | `ref`, `parent` | `before`/`after`/`index` | The new path (descendant paths change too, and are returned with it) |
| `issue_tree_done` | `ref` | `summary`, `artifacts[]`, `cascade: false` | `review`, or the `has-open-children` error |
| `issue_tree_note` | `ref`, `text` | — | The note count after appending |

Two details for `add`:

- **Without `parent`:** create a top-level project root; give its working directory with `originDir`. An existing root with the same `originDir` is not reused automatically — browse first and decide.
- **Duplicate detection:** under the same parent, a title that is identical after normalization (full-width/half-width, case, punctuation) returns `duplicateOf`. The node is still created but flagged, and the caller decides whether to merge. Nothing is checked across parents, since the same module name under two projects is legitimate.

`add_many` uses `ref` as a batch-local name and `parentRef` to point at another item created in the same call, so a project root, its modules and their tasks land in one round.

The `done` gate: an agent can only reach `review`, even with `cascade`. The result text always says "submitted, awaiting confirmation", so the model does not tell the user "done".

### 6.1 System-prompt guidance

Injected through `ctx.systemPrompt.section()`. The rule is to spell out **when not to record**, otherwise the list drowns in noise:

- When starting long work (across sessions, across days, with clear phases), call `browse({ depth: 2 })` first to find an existing root and module; **reuse it, only add when missing**;
- When a turn reveals "waiting for a reply", "next week", or "promised someone", record it under the right module — never create a new project root;
- **Do not record:** things this session finishes in one step, things already done, pure discussion;
- After recording, say in one sentence which path it went to; never restate the body;
- Report completion through `issue_tree_done`, never as "already done".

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
    order.js            fractional index between/after/renumber
    store.js            file store, lock, undo history, mirror export
    service.js          IssueTreeService (TypertRemoteService)
    tools.js            the six tools
    prompt.js           the system-prompt section
    refs.js             resolveRef / paths / external refs
    markdown.js         Markdown export
    dispatch.js         hand-off and turn/end observer
  client.js             panel (tree + detail)
  locale/{en,zh}.json
  icon.svg
  docs/DETAIL.md        plugin detail page
  test/                 pure functions + store + tool schema
```

### 7.2 Storage

The authoritative data is one JSON file: `~/.dsh/issue-tree/tree.json`, or any absolute path through `storePath` (a repository, a NAS). Its shape is `{ schema: 2, seq, nodes: [], undo: [], updatedAt }` (a schema-1 `trash` field is dropped on read).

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

The ops are `snapshot`, `query`, `get`, `add`, `addMany`, `update`, `move`, `done`, `review`, `note`, `remove`, `undo` and `exportMarkdown`. The tools call the same `IssueTreeService` in process, never over HTTP.

Fence: every request must carry `x-issue-tree-client: 1` (a cross-site form cannot set a custom header) and, when present, `Origin` must match `Host`; `OPTIONS` answers 405 so no CORS preflight passes. Change delivery is a 5-second poll plus an immediate refresh after each write — no SSE, because the data is small and polling survives disconnects.

### 7.4 Write path

Every write goes through one `mutate()` in the service:

1. Snapshot the in-memory index, validate (structure, state machine, references, optimistic concurrency via `ifUpdatedAt`)
2. Write each affected row to the domain tables (`nodes` / `undo`) within one transactional unit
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
┌ toolbar ─ search / status filter / tags / all|open / new root ─────────────┐
├ tree (left, resizable) ────────┬ detail (right) ────────────────────────┤
│ ▾ shadow-of-playstation  3/7 │ streaming / reconnect            [×]    │
│   ▾ streaming              2/5 │ ● open  P1  due 12-05  #streaming     │
│     • reconnect        ●  1/2  │ ── description ─────────────────────---│
│     • auto bitrate     ○       │ ── steps 1/2 ─────────────────────────-│
│   ▸ script recording      0/4  │ ── linked docs ────────────────────────│
│ ▸ other project           0/9  │ ── notes 3 ───────────────────────────-│
└────────────────────────────────┴───────────────────────────────────────┘
```

- **Tree rows:** collapse chevron, status dot (`○` open / `◐` doing / `⊘` blocked / `◎` review / `●` done / `✕` cancelled), title, `done/total`, due chip, review badge. Indent 14px per level; past five levels the indent stops growing and a `⋯3` marker appears instead (hover for the full path), so an eighth level does not squeeze the title into a vertical strip.
- **Flat view:** a "list" toggle on the toolbar shows every open leaf, grouped overdue → today → this week → rest. This is the replacement for the main list in `issues.md`: the tree files things, the flat view answers "what today".
- **Detail:** inline editing of title, body, status, priority, due date, tags, steps and links; the activity trail is collapsed by default; `⌘Z` undoes a deletion for 8 seconds.
- **Drag and drop:** dropping onto a row makes it a child (lower third of a row = sibling plus reorder). Every drop has a keyboard equivalent (`m` opens a "move to…" picker, arrows pick the target, Enter confirms) — otherwise accessibility is zero.

### 8.3 Keyboard

`↑/↓` move · `←/→` collapse/expand · `Enter` open detail · `n` new child · `⇧N` new sibling · `e` rename · `Space` complete (a human goes straight to `done`) · `m` move · `Delete` delete (with undo) · `/` search · `Esc` close detail / clear search.

### 8.4 Empty states and first use

- No roots: list recently opened workspace directories and offer "create as project node" (writes `originDir`).
- Empty node: one row, "add the first child".
- First open: three lines of explanation — "the tree classifies, tags cut across, the list is today".

### 8.5 Mobile

One column with drill-down: list → node → child list plus a detail drawer; crumbbar pinned at the top, back returns one level. 44px touch targets; drag and drop is unavailable and "move to…" takes over.

### 8.6 Visual

Only `--dsw-alias-*` theme tokens; spacing, row heights and filter pills copied from comparable host controls (Plugin Manager, the tasks page). No `dsh-client-ui-primitives` import (it changes without notice); native elements styled to match.

---

## 9. Configuration

| Key | Default | Meaning |
|---|---|---|
| `storePath` | `~/.dsh/issue-tree/tree.json` | Store file; may point at a repository or a NAS |
| `undoLimit` | `10` | Undo entries kept |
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

## 11. Hand-off (P1, manual for now)

The panel's "hand to a new session" button builds a brief from the node's path, body and numbered steps and passes it to `uiWorkspace.startSession`, so the new session starts with the context. The brief explicitly asks the agent to call `issue_tree_done`, so the node reaches `review` when the work ends.

What is **not** implemented is the host-side observer that would move a node to `review` by itself when its session ends cleanly (`turn/end: completed`), attaching the last reply and touched files. That needs the new session id bound to the node at hand-off time and a host subscription to that session's turn/end event; deferred until manual hand-offs have seen real use.

---

## 12. Observability and errors

- A `health()` equivalent: node count, depth distribution, last write, mirror state, registered tool count.
- Error codes: `node-not-found` / `ambiguous-ref` / `cycle` / `depth-limit` / `has-open-children` / `conflict` / `invalid-status` / `invalid-order` / `undo-empty` / `undo-conflict`. Every one carries a machine-readable `reason` and a readable fallback message shared by the panel and the tools.
- Write failures are never swallowed: the panel shows an inline error with Retry; tools return structured errors instead of throwing strings.

---

## 13. Testing and acceptance

| Layer | Content |
|---|---|
| Pure functions | Fractional index (still ordered and bounded in key length after 10k random inserts), move/cycle, rollup, state machine, ref resolution (ambiguous/missing/case), markdown parser (the real `issues.md` as a fixture) |
| Storage | write-reload consistency, undo round-trip (delete/edit/move), the ten-entry cap, schema upgrade, `ifUpdatedAt` conflict |
| Tools | run all eight schemas through the host's own validator; assert error paths (parent with open children, same name across projects, too deep) |
| UI | preview renders at 390 / 601 / 1280; an eight-level tree does not overflow; keyboard navigation; the keyboard equivalent of drag and drop |
| Acceptance | build a project and a module by hand, complete one item from the flat view, have an agent `add` a node and `browse` it back, delete a module and undo the whole branch |

---

## 14. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| One JSON file admits one writing host | Two machines writing overwrite each other | Single host in P0; `.lock` makes the second writer fail as `store-busy` instead of silently overwriting; multi-machine sync is a P2 decision |
| Deep trees are hard to use | Titles get squeezed past eight levels | Cap the indent, keep a path crumbbar, offer "move to…" by keyboard, and let the flat view take over |
| Agents create noise | The list rots | The guidance says what not to record; same-title dedupe; `add` must land under an existing root; bulk archive in the panel |
| The document grows | Slow first paint | No sharding before 10k nodes; truncate lists by depth/page and virtualize the client past 500 rows |
| Polling lag | Another session's write shows up to five seconds later | Refresh immediately after each write, plus a five-second poll; the data is small enough that SSE is not worth it |

---

## 15. Phases

P0 and P1 are in place; the remaining items are listed in the README under "Not built yet".

**P0 (done):** JSON file store and lock, tree model and pure functions, eight tools, the session-header floating panel, flat list, drag and drop, bulk actions, undo history.

**P1 (done):** undo toast, the `review` flow, manual hand-off (brief + new session), Markdown mirror, mobile layout.

**P2 (not done):** multi-machine sync, cross-project overview, saved views, template trees, dependency edges, and the hand-off auto-close observer.
