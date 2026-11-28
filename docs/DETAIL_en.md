# Issue tree

A tree-shaped, cross-session todo register for DeepSeek Harness.

Categories nest to any depth (`atlas-desk / sync / merge`) and todos are the leaves. The panel edits the same tree the agent tools write, so a person and an agent never keep two lists.

## What it does

- **Categories and todos.** A category can hold other categories and todos; a todo is a leaf. A category's detail carries "＋ New category" and "＋ New todo"; a todo has neither.
- **Progress is computed, never stored.** Every row shows a completion percentage from its leaves, and 100% renders as done.
- **Two states, honestly closed.** Status is `open` or `done`; a category cannot be marked done while descendants are open, and its status dot is read-only.
- **Priority P0–P2.** A todo shows its own priority, else its nearest ancestor's, else `P0`; a category shows only its own value (`N/A` when unset).
- **Session linking.** Link a todo or a whole category to a DSH session — a category links every descendant. A linked todo's ▶ sends it into that session and starts working on it.
- **Deleting asks first.** Removing a node takes its whole branch and cannot be undone; the panel confirms and says how many descendants go with it.
- **Stable addresses.** Nodes answer to an id (`n_…`), a path (`/project/module/task`), or an `externalRef` you type in yourself (`T-05`).

## Using it

1. Click the tree icon in the session header (left of the "…" menu). The tree opens as a floating card; pin it to keep it open.
2. Select a category and use the buttons at the bottom of its detail to add a subcategory or a todo.
3. Toggle select mode for bulk mark-done and delete; the eye icon hides completed nodes.
4. Agents reach the same data through the `issue_tree_*` tools: browse before adding, and they cannot delete.

## Limits

- One host writes the store at a time; the file is `~/.dsh/issue-tree/tree.json` (or `storePath`).
- Hand-editing that file while the host runs is not supported; export Markdown instead.
- There is no import: rebuild a legacy list through the agent tools.
- The panel is served by the Web UI; headless profiles get the tools but no page.
