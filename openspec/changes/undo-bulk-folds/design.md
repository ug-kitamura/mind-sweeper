## Context

Read from the code at 0.2.2 + PR 96:

- A record of undo (`Snapshot` in `editor/history.ts`) is a copy of the whole tree, the indent, the selected node and the several selected nodes. The copy includes `collapsed` of every node, so "Undo" of an edit already shows the folds of the moment just before that edit, and "Redo" the folds of the moment "Undo" was asked.
- `EditorState.setAllCollapsed` (`editor/state.ts`) settles the input (`foldAll`: commit), sets `collapsed` on every node, moves the selection to the topmost ancestor below the root when folding, and notifies `{ tree, folds }`. It takes no record. It is not refused in view-only mode ("Expand all" and "Collapse all" work during a presentation).
- `undo()` and `redo()` restore a record and notify `{ tree, restored, content }`. The coordinator (`MindMap.onEditorChange`) then asks for a save (`content`), which also remembers the folds and lets the outline follow (`syncFolds` in `obsidian/host.ts`), and brings the selected node into view (`restored` → `layout.show`).
- The commands part (`ui/parts/commands.ts`, `setAllCollapsed`) wraps the editor's command: `layout.requestFit(wait)` before it (unfolded nodes are rendered a moment later and must not be shown at a wrong zoom), `viewport.fitOnLayout(whole)` after it, then `layout.schedule()`.
- The viewport can already put a remembered view back on the next fitting layout: `pendingView` (set by `reset(view)` when a note is opened) is applied by `restoreOrFit`, as the point at the center of the pane and the zoom. `getViewState()` gives the same form.
- `editor/state.ts` is exactly 500 lines, the limit of `npm run check:structure`.
- The kept history (`KeptHistory`) is the two stacks as they are, so anything that is a record survives leaving the note.

## Decisions

1. **Only the two bulk commands are steps** (decided with the author in issue 94). Every other fold stays outside.
2. **A step of folds alone is an ordinary record with a mark.** `setAllCollapsed` takes the same `Snapshot` as an edit before it changes anything and pushes it when something changed. One stack keeps the order with the edits, the limit of 100 and the kept history work unchanged, and "the folds of that moment, not a mix" needs no extra code: going back past a bulk step and then past an edit restores two whole states one after the other. The cost is one copy of the tree per press, the same as one edit. A separate list of fold states was not taken: it would have to be kept in step with the stack of edits on every undo, redo, limit and load.
   - The record carries `foldsOnly: true` (the name is free). The mark belongs to the step, not to a state: when a marked record is popped by undo, the record pushed to redo is marked too, and the other way round. `History` does this, so `state.ts` does not grow.
3. **A press that changes nothing is not a step.** "Changes" means that the effective fold (`collapsed` and has children) of at least one node differs after the press. The selection cannot change without that: "Collapse all" moves it only when it is deeper than the first level, and then an ancestor with children was open and is now folded. Without a change the record is dropped, "Redo" is left alone, and the notification and the fit of the view are as today.
4. **The selection returns**, the several selected nodes included; it is in the record already.
5. **Redo brings back the moment "Undo" was asked**, not a new run of the command, exactly as redo of an edit does. Right after the press the two are the same. If the user unfolded a branch after "Collapse all", then undid and redid, the branch is unfolded again: nothing the user did by hand is lost by going back and forth.
6. **The notification after undo or redo of such a step is `{ tree, restored, folds }` without `content`.** No save is asked for a note that did not change (a save would write the same text and move the file's time on some setups). `folds` makes the store remember the folds and the outline follow, through the path a single fold already uses (`onFoldChange` → `syncFolds`).
7. **The view returns too.** "Expand all" fits the whole map and "Collapse all" fits what remains, so the zoom after the press belongs to the press. An undone "Expand all" that kept the zoom would show the folded map small in a corner, and the user would have to fit or zoom by hand: not what "Undo" means. So:
   - The record of a bulk step carries where the view was just before the press (the zoom and the map point at the center of the pane; the form of `getViewState()` without the selection). The record pushed to the other stack on undo or redo carries the view of that moment. The editor only carries the value; the type is declared in `editor/history.ts` and nothing in `editor` reads its fields.
   - The commands part hands the current view to `setAllCollapsed`, `undo` and `redo`. The notification after undo or redo of a bulk step hands the recorded view back (`EditorChange` gets one field for it, null in every other case).
   - The coordinator, on such a notification, puts the view back the way a note is opened with a remembered view: `layout.requestFit(wait)` with the same wait as "Expand all" (nodes that come back are rendered a moment later; with nothing to render the layout runs at once) and a pending view for `restoreOrFit`. The nodes are placed without animation, as after the bulk commands themselves. A new small method on the viewport sets the pending view without the rest of `reset`.
   - A view that is waiting to be put back counts as the current view (`getViewState()` returns it instead of null), so that "Undo" and "Redo" pressed faster than the wait do not lose it. A bulk press drops a view that is still waiting: it fits the map itself. (Added during the implementation.)
   - Handing a view back ends the keeping of a centered node after a jump (a row of its own in `STOPS` of `ui/rules/camera.ts`); otherwise the node would pull the view away again. (Added during the implementation.)
   - The wait moves to `ui/rules/camera.ts` (`UNFOLD_RENDER_WAIT_MS`), where both the commands part and the coordinator can read it. The view is as exact as `getViewState()`: the zoom to 0.001.
   - Such an undo can select another node without a change of the content, so the color of a node jumped to is taken away also when a restored state selects another node (the rule "until another node is selected" of the outline jump, unchanged). (Added during the implementation.)
   - When no view was recorded (`getViewState()` gave null: the pane was hidden or a fit without a view was waiting), the selected node is brought into view, as after every other undo.
   - Undo and redo of every other step stay as they are (`layout.show(selected)`, the zoom unchanged).
   - Not taken: fitting the map again after the undo (the view before a "Collapse all" was usually not a fitted one), and keeping the view as it is (above).
8. **During a presentation the press is recorded like anywhere else**; "Undo" and "Redo" stay refused there and work afterwards. One rule everywhere ("the two are always steps") is easier to hold than an exception, and it gives back the working folds after a presentation that began with "Collapse all". A record taken in view-only mode holds `hidden: true` on comment nodes; until now no record was ever taken there. Restoring happens only outside view-only mode, so `hidden` is cleared when a record is restored (or when it is taken; the implementer chooses the smaller one). Chosen by the AI; not yet confirmed by the author.
9. **Leaving the note**: nothing special. The step is in the stacks, so it is kept and handed back with them, and dropped with them when the text of the note differs.
10. **Where the code goes.** `state.ts` is full: `setAllCollapsed` moves to `editor.ts` beside `setHeadingFolds` (the other command that changes many folds), with whatever small protected access to the records it needs; the mark is passed on inside `History`. The flow of a command in the header of `state.ts` and "Source layout" of `docs/design-notes.md` are updated.
11. **Nothing differs between desktop, a tablet and a phone.** "Undo" is offered wherever it already is (the keys, the two menus, the buttons at the bottom left on mobile) and becomes enabled after a bulk press because `canUndo` reads the same stack.

## Risks

- The order of `requestFit` and the change of the tree: the bulk commands ask for the fit before the editor's command, and here it is asked from the notification, after the tree changed but in the same task, before the frame that lays out. The interaction tests must show that no frame shows the restored nodes at a wrong place or zoom (the test "Expand all never shows a zoom fitted to the map as it was before unfolding" is the model).
- Sizes that settle later (thumbnails) can shift the map a little after the view was put back. The view is a point of the map, so the picture is the same unless sizes differ from before the press; accepted.
- A large note (issue 82 works on these): one more copy of the tree per bulk press, like an edit. No walk is added to ordinary edits.
- Issue 82 is being worked on at the same time in the same repository; `viewport.ts`, `commands.ts` and `docs/verification.md` may meet. The other thread has been told which files this change touches.

## Open points for the author (chosen by the AI, easy to change)

- The view returns with the folds (decision 7).
- A press during a presentation is a step (decision 8).
- The step survives leaving the note (decision 9), because every step does.
