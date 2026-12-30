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
2. Above, it asks the new part (`parts/busy.ts`, `BusyPort.run(work)`): the part shows the spinner, holds the layout, and calls `work` (the rest of `refresh`) after the spinner has been painted: in a task of its own after two animation frames, or after 100 ms without a frame (a window that is not shown gets no frames). A task after the frame and not the frame itself: otherwise that frame goes through the thousands of new nodes once before they are placed (about 0.1 s on the harness). Then it waits for the layout to settle (`LayoutPort.idle`) and one more frame, and removes the spinner.
3. A `refresh` that arrives while one is waiting does nothing: the waiting one will sync the tree as it is then. A note loaded in its place ends the wait first, so that a small note is not delayed by a large one before it.
4. No wait when an input field is open. When one is about to be opened, the wait ends there: the input field part asks for the new elements at once (`BusyPort.flush`) after it has made its node visible. (Corrected during implementation: the first version named only a reload from outside while typing, which `load` could have told `refresh`. `Tab` on a folded node with thousands of children is the same case: the new child's field opens in the task of the key, and without the element the draft would stay without a field.) The spinner is then taken away before it is ever painted.

### The layout is held while the nodes are not built

Between the change of the tree and the delayed sync, the tree has nodes without elements. A layout in that gap would place the old nodes for the new tree (the new ones counting as empty) and fit the view to that. So `LayoutRunner.layout` returns at once while held (`LayoutPort.hold(on)`), and releasing schedules a layout. Requests made meanwhile (`requestFit`, `show`, `centerOn`, the view to restore) are kept and used by that layout, as they are today when a layout comes a frame later.

`requestFit(waitMs)` starts its wait for Markdown rendering when it is called. The delayed sync can use that time up before any rendering starts, so releasing the hold starts the wait again when a fit is still requested (the same number of milliseconds).

Two more times would run out during the hold (found during implementation):

- `Viewport.fitOnLayout(true)` ("Expand all") says "the whole map, and again on every layout for 1.5 seconds", as a point in time. Without the spinner it is called after the nodes are made; with it, before. So the release moves that point by as long as the layout was held (`ViewportPort.extendRefit`).
- The first of these fits was decided by the same clock: when making and measuring took longer than 1.5 s, the map was fitted like a note opened for the first time (50% to 100%) and not whole. That was so before this change (reproduced on `d095ed5` with the processor slowed to a third: 50% instead of 20%), and it is what a freeze of about 4 s in the real app would have met. `restoreOrFit` now fits the whole map whenever that was asked and not cancelled, and starts the 1.5 s there if they are over.

`LayoutPort.idle` (the export, and the spinner itself) waits for the release too. Its longest wait of 3 s is counted from the release, because making the nodes can take as long. It cannot hang: every hold ends (below).

### Input is ignored while it shows

- The spinner's element covers the pane and takes pointer events (`shield`), so nothing under it is pressed, dragged or scrolled.
- What goes to the element with the focus, or up from the spinner to the root: the part listens on the root in the capture phase, before every other listener, and stops `keydown`, `pointerdown`, `wheel`, `contextmenu`, `copy`, `cut`, `paste`, `dragover` and `drop` (with their defaults, so that a dropped file is not opened by the browser or Obsidian). `pointerup` and `pointercancel` go on: one that began on the spinner is unknown to the pointer part, and one that began before is dropped when the wait starts, as when the system takes the pointer away (`Pointer.interrupt`; nodes being carried go nowhere, a hold opens nothing, and fingers that stay on the map do nothing until they are lifted). (Corrected after the review: such a press went on, and could fold or drop under the spinner.)
- Obsidian hands the keys of the map to `MindMap.handleKey` through its key scope, not through the page. That answers "handled" while the spinner shows, so the key does not become Obsidian's (`F2` would rename the file). Only for a key that the map would take without the spinner (`Keyboard.takes`): the scope is that of the whole pane, so it also gets the keys pressed in the pane's title field, and `Enter` there must go on (corrected after the review: every key was taken).
- What is typed in the search field goes on. A character lost there would leave a wrong word in the field. The jump it causes is a change like the ones from outside the map, below.
- Events that the browser queued while the script was busy arrive after the sync; the spinner is still up until the layout settles, so they are ignored too. This is deliberate: a key pressed blind during a freeze should not act on a map the user has not seen yet.
- Commands from outside the map (Obsidian's command palette, the header buttons, the outline) are not blocked by this: they change the tree, and `refresh` does nothing until the waiting sync runs, which then shows the latest tree.
- "Fit to view" is the one of them that does not change the tree. While the spinner shows it is not carried out on the old map: the next layout fits the whole map, with the new nodes, as after "Expand all" (`Commands.fit`; corrected after the review). Carried out at once it fitted the nodes from before, and it ended the fit of the whole map that "Expand all" had asked for, so the map appeared at 50% instead of whole. Ignoring the button was not chosen: outside the map nothing shows that it would do nothing, and what it asks for is clear. For the same reason a remembered view that still waits for the first layout gives way to a fit asked for meanwhile (`Viewport.fitOnLayout`).
- A command that adds or edits a node ends the wait, as `Tab` does (above), and its field is open before the layout has run. The new node is then not placed, and a node that is not placed is hidden while the layout waits for rendering. A hidden element cannot take the focus, so the field stood there without it, what was typed was lost and an empty new node stayed. (This was so before the spinner when both came in one task; the wait gives it time to happen. Found in the review.) The node being edited is now hidden by `opacity` and not by `visibility` (`styles.css`, the same while a note is loading): it takes the focus and the next key, and it is still not seen at the root's place.
- Another change of the tree during the wait (a heading folded in the outline, a node added by a command) does not take back the fit that "Expand all" asked for: the map appears whole, with that change in it, as when the change comes after the map has appeared. Only the fitting again in the 1.5 s after that is dropped, as after every change of the tree. Before, both were one value (`refitUntil`), and the map ended at the zoom of a first opening (50% to 100%), which nobody had asked for. What the next fitting layout does is now a value of its own (`Viewport.fitWhole`), set by who asks for the fit and cleared when it is done, by "Collapse all" and by a load. Dropping the fit was considered (the change is the user's latest wish), but there is no other view to end in: the one from before belongs to the folded map.

### The look

- A ring, 28px in the pane and 1em in a message, drawn with borders (three sides in `--text-faint`, one in `--interactive-accent`), turning once in 0.8 s by `@keyframes` on `transform`, with `will-change: transform` so that it has a layer of its own and the compositor turns it while the main thread is busy. This is the one place where `will-change` is right: the layer is tiny.
- In the pane it sits at the center, on a round patch of `--background-primary` (10px around the ring) with the same shadow as the messages, so that it reads on top of a map and in an empty pane, in the light and the dark theme. The map behind is not dimmed (a flash of dimming on every large unfold would be noise).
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

- The delay makes a tree change asynchronous for large changes. Tests and callers that read the page right after such a change see the old page for two frames. Only changes above 2,000 new nodes are affected. Of the existing interaction tests one meets it (it loads an unfolded note of 2,439 nodes, and waits for the map to appear as it did); the largest "Expand all" of the others creates 1,872 (`?big=2400`).
- A layout held forever would freeze the map. The hold is released in a `finally`, on teardown, when a new note is loaded, and when an input field opens.
- Whether the spinner really keeps turning during the freeze depends on the compositor of the real app (Electron on a PC, WebKit on a phone and a tablet). In the harness's Chromium it does: pictures of the page taken while the script is busy differ from frame to frame, and an interaction test holds that. For the real app: `docs/verification.md` number 49.
- Known and accepted: when the presentation is entered before a note has been laid out for the first time, the view remembered for that note is not restored. Entering and leaving the presentation both fit the whole map, so the remembered view would be gone in any case, and keeping it for the first layout would show the presentation at a zoom that nobody asked for (`Viewport.fitOnLayout`).

## For the author to confirm

1. The number 2,000 (about half a second to a second of work).
2. The spinner alone at the center of the pane, without a text, and the map behind not dimmed.
3. Keys and clicks during the wait are dropped, not kept for after.
4. The spinner also in the "Exporting…" and "Copying…" messages.
5. It turns even when the setting "Animation" is off.
