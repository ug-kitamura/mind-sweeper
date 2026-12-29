## Context

Second change for issue #82, after `draw-only-what-is-near-the-pane`. That change made moving around a large unfolded map fast; it could not make unfolding it fast, because each node's size comes from its element, so every node has to be created and measured once. This change does not make anything faster. It shows that the app is working.

## Decisions

### When: more than 2,000 nodes to create at once

- Creating and placing a node costs about 0.2 ms on the test harness (1.6 s for 7,536 new nodes) and more in the real app, where titles with Markdown go through Obsidian's renderer. 2,000 nodes are roughly half a second to a second. Below that a spinner would only flash.
- What is counted is the nodes that the next sync will create: nodes shown (not behind a fold, not hidden in a presentation) that have no element yet. The count stops as soon as it passes the number. It is a pure function (`src/ui/rules/busy.ts`: `BUSY_NODES`, `freshNodes(root, has, limit)`), with unit tests.
- The number is not `LARGE_NOTE_NODES` (1,000, which note opens folded) nor `MANY_NODES` (400, what is animated and what is drawn): those are about the size of a map, this one is about the length of one wait. It equals `EXPORT_NODE_LIMIT` (2,000) by coincidence.

### Where: the coordinator's `refresh`

Every change of the tree reaches the screen through `MindMap.refresh` (`syncAll`, then the counts, the panel, the buttons and a layout). That is the one place that knows a long sync is about to start, whatever asked for it ("Expand all", a load, a fold, a jump, an undo or redo). So the wait is there, not in the commands:

1. `refresh` counts the nodes to create. At 2,000 or fewer it does what it does today, in the same task.
2. Above, it asks the new part (`parts/busy.ts`, `BusyPort.run(work)`): the part shows the spinner, holds the layout, and calls `work` (the rest of `refresh`) after the spinner has been painted: after two animation frames, or after 100 ms if no frame comes (a window that is not shown gets no frames). Then it waits for the layout to settle (`LayoutPort.idle`) and one more frame, and removes the spinner.
3. A `refresh` that arrives while one is waiting does nothing: the waiting one will sync the tree as it is then.
4. No wait when an input field is open or about to be reopened (a reload from outside while typing): `load` restarts the input right after the tree changed and needs the node's element. That case syncs at once, as today.

### The layout is held while the nodes are not built

Between the change of the tree and the delayed sync, the tree has nodes without elements. A layout in that gap would place the old nodes for the new tree (the new ones counting as empty) and fit the view to that. So `LayoutRunner.layout` returns at once while held (`LayoutPort.hold(on)`), and releasing schedules a layout. Requests made meanwhile (`requestFit`, `show`, `centerOn`, the view to restore) are kept and used by that layout, as they are today when a layout comes a frame later.

`requestFit(waitMs)` starts its wait for Markdown rendering when it is called. The delayed sync can use that time up before any rendering starts, so releasing the hold starts the wait again when a fit is still requested (the same number of milliseconds).

### Input is ignored while it shows

- The spinner's element covers the pane and takes pointer events (`shield`), so nothing under it is pressed, dragged or scrolled.
- Keys: the coordinator's `keydown` listener stops the event while busy. So does the wheel.
- Events that the browser queued while the script was busy arrive after the sync; the spinner is still up until the layout settles, so they are ignored too. This is deliberate: a key pressed blind during a freeze should not act on a map the user has not seen yet.
- Commands from outside the map (Obsidian's command palette, the header buttons, the outline) are not blocked by this: they change the tree, and `refresh` does nothing until the waiting sync runs, which then shows the latest tree.

### The look

- A ring, 28px in the pane and 1em in a message, drawn with borders (three sides in `--text-faint`, one in `--interactive-accent`), turning once in 0.8 s by `@keyframes` on `transform`, with `will-change: transform` so that it has a layer of its own and the compositor turns it while the main thread is busy. This is the one place where `will-change` is right: the layer is tiny.
- In the pane it sits at the center, on a round patch of `--background-primary` with the same shadow as the messages, so that it reads on top of a map and in an empty pane, in the light and the dark theme. The map behind is not dimmed (a flash of dimming on every large unfold would be noise).
- `role="status"` and `aria-label` (wording `busy`: "Working…" / "処理しています…").
- It is not part of an exported picture (it is outside the world element, like the messages).
- The setting "Animation" does not stop it. That setting is about decoration (nodes gliding, messages fading); a spinner that does not turn says the app hangs.

### In progress messages

`Messages.show(text, 0)` is, by its own contract, a message that stays until its work ends. Such a box gets the class `is-busy` and the small spinner before the text (a pseudo-element); `set(text, ms)` with a time removes it. No call site changes: the export and the copying of imported files get it.

## What was dropped

- Building the nodes in steps over several frames while the spinner shows: the app would stay responsive, but every part that assumes "the tree's shown nodes have elements" would have to cope with a half-built map for many frames, and the author asked for a spinner instead of steps.
- A spinner for "Collapse all" and for folding: they take 0.1 to 0.2 s on 8,322 nodes now.
- A text next to the spinner in the pane ("Expanding…"): the author's policy is to avoid excess display; the spinner alone says it.

## Risks

- The delay makes a tree change asynchronous for large changes. Tests and callers that read the page right after such a change see the old page for two frames. Only changes above 2,000 new nodes are affected; the existing interaction tests stay below it (the largest, `?big=1300`, creates 1,008 nodes at once).
- A layout held forever would freeze the map. The hold is released in a `finally`, on teardown, and when a new note is loaded.
- Whether the spinner really keeps turning during the freeze depends on the compositor of the real app (Electron on a PC, WebKit on a phone and a tablet). The harness cannot show it; `docs/verification.md` number 46.

## For the author to confirm

1. The number 2,000 (about half a second to a second of work).
2. The spinner alone at the center of the pane, without a text, and the map behind not dimmed.
3. Keys and clicks during the wait are dropped, not kept for after.
4. The spinner also in the "Exporting…" and "Copying…" messages.
5. It turns even when the setting "Animation" is off.
