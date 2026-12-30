# Design: undo every fold

## Context

Today (`undo-bulk-folds`, archived 2026-12-30) only `Editor.setAllCollapsed` records a step. Its record is an ordinary
`Snapshot` (a copy of the whole tree, the selection, `foldsOnly: true`, the view). `EditorState.restore` replaces the tree with
the copy, so an undo of anything also takes back every fold made since that was not recorded. The folds that are not recorded:

| Entry | Where | Today |
| --- | --- | --- |
| A node (click, fold dot, `Space`, `Backspace`, `→`, node menu, touch) | `EditorState.toggleFold` | emits `{tree, folds}` |
| Obsidian's outline | `Editor.setHeadingFolds` | emits `{tree, folds}` when something changed |
| A jump that unfolds ancestors (search, link, Obsidian asking for a line) | `EditorState.revealAndSelect(ref, true)` | emits `{tree, folds: opened, selectionBefore}` |
| Starting to edit a node inside a fold | `revealAndSelect(ref, false)` via `prepareEdit` | not remembered |
| Unfolding as part of an edit (add child, paste, move, displaced node) | inside `mutate` / `commit` | part of the edit's record |
| Folds applied on load | `load` | history is cleared or adopted there |

Measured (Node, 8,201 nodes): `cloneTree` takes 2.7 ms and 100 copies hold 133 MB.

## Goals / Non-Goals

- Goal: one `Ctrl+Z` takes back exactly one fold command, in the order they were made, mixed with edits.
- Goal: a fold step costs almost nothing in memory and time, also in a note of several thousand nodes.
- Non-goal: steps for the selection alone, for the view alone, or for showing tall code, quotes and tables in full.
- Non-goal: merging several folds into one step.

## Decisions

1. **Which folds are steps.** `toggleFold`, `setHeadingFolds`, `setAllCollapsed`, and `revealAndSelect` when it is remembered
   (`remember` true) and an ancestor was folded. Each records only when a fold really changed. `prepareEdit` (not remembered)
   stays outside: it is followed by an edit, whose record covers it. Unfolding inside an edit stays part of that edit.
2. **A light record for a step of folds alone.** It holds: the ids of the folded nodes that have children, the selection (`selectedId`,
   `picked`), the kind of step (one that fitted the view: "Expand all" / "Collapse all"; or not), and the view (only for the
   former). No tree. Restoring sets `collapsed` on the current tree from the ids, then the selection. This is valid because a
   step of folds alone never changes the tree, and every record below or above it that does is a full record that brings its
   own tree with its own ids: when a light record is at the top of a stack, the current tree is the one it was taken on.
   `History.undo` / `redo` ask the state for "the current state in the form of the record just taken" (light for light, full for
   full), so the other stack gets the same kind.
3. **Ids and the kept history.** A reload of a file changed outside clears the history (as today). A history handed back to
   `load` is adopted only when the text is equal; the tree then gets the numbers of the kept tree (`adoptNumbers`) when
   `sameTree` holds. If it ever does not hold, the kept history is dropped instead of adopted (light records would point at
   nothing). Ids that a light record names and the tree does not have are skipped.
4. **The view.** Undo and redo of a fold step that did not fit the view notify `{tree, restored, folds}` with no view and no
   request to fit: `MindMap.onEditorChange` then does what it does after undo of an edit (`layout.show(selected)`): the zoom
   stays, the selected node is brought into view when outside. The fit-and-return path stays for the two bulk commands only.
   The condition in `onEditorChange` must therefore not be "restored and folds" any more but "restored and the step fitted the view".
5. **The jump color.** Undo of a jump step selects the node selected before the jump; the orange of the jump goes (the
   existing rule of `restored` with another selection).
6. **Presentation.** Fold steps are recorded in view-only mode as the bulk ones already are; `canUndo` stays false there. After
   the presentation they are undone like any fold step (no fit). A light record does not touch `hidden`; `markHidden` is not
   needed on restore of a light record (the mode did not change the tree), but restoring a full record keeps calling it.
7. **Limits.** `History.record` drops the oldest record while more than 100 full records or more than 500 records in all are
   on the undo stack (`UNDO_LIMIT = 100` keeps its meaning for changes of the note; a new constant for the total).
8. **Outline folds are steps** even though they are made outside the map: otherwise the next undo on the map would take them
   back silently, which is the surprise this change removes. One notification from the outline (one or several headings) is
   one step.
9. **`state.ts` is at 499 lines.** The light record, taking it and applying it live in `history.ts` or a new small file of
   `src/editor/`; `toggleFold` and `revealAndSelect` may move to `editor.ts` if needed, as `setAllCollapsed` did.

## Risks / Trade-offs

- Browsing fills the history: an older edit is reached only after undoing every fold made since. Accepted by the author for
  the trial; the limit of 500 steps and the separate count of edits keep edits from being pushed out.
- A fold after an undo clears "Redo". Same as any new step.
- A jump that unfolds is a step, so `Ctrl+Z` after a search jump goes back to the node selected before, with the branch folded
  again. A jump that unfolds nothing is not a step (selection alone is never a step).
- Decisions made by the AI: 4 (no view return for a single fold), 5, 6 (presentation folds are steps), 7 (the numbers 100 and
  500), 8 (outline folds are steps), and that jumps are steps. The author tried the build and chose this rule on 2026-12-30
  without objecting to these points; none of them was discussed one by one.
