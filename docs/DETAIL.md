# Issue tree

A tree-shaped, cross-session todo and issue register for DeepSeek Harness.

Any node can have children, to any depth: `shadow-of-playstation / streaming / reconnect`. The panel edits the same tree the agent tools write, so a human and an agent never keep two lists.

## What it does

- **The tree classifies, the flat list shows today.** Group work by project and module; switch to the list view to see every open leaf, grouped overdue → today → this week → later.
- **Progress is computed, never stored.** A parent shows `3/7`; leaves are counted on read.
- **Completion has an owner.** An agent can move a node to *review*; only a human confirms *done*. Parents cannot close while descendants are open.
- **Deleting is reversible.** The last ten operations can be undone from the toolbar, `Ctrl+Z`, or the history dialog; removing a branch brings the same ids and order back.
- **Stable addresses.** Nodes answer to an id (`n_…`), a path (`/project/module/task`), or an `externalRef` you type in yourself (`T-05`).

## Using it

1. Click the tree icon in the session header (left of the "…" menu). The tree opens as a floating card; pin it to keep it open.
2. Create a project root, then modules, then tasks. `n` adds a child to the selection.
3. Agents reach the same data through the `issue_tree_*` tools; they browse before adding and must not create project roots on their own.

## Limits

- One host writes the store at a time; the file is `~/.dsh/issue-tree/tree.json` (or `storePath`).
- Hand-editing that file while the host runs is not supported; export Markdown instead.
- The panel is served by the Web UI; headless profiles get the tools but no page.
