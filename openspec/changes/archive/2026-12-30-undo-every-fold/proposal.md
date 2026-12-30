# Undo every fold

## Why

`undo-bulk-folds` made "Expand all" and "Collapse all" steps of undo and left a fold of one node outside. The author tried the
trial build in the real Obsidian (2026-12-30) and found the result startling: after "Collapse all", opening and closing other
nodes for a while, and then `Ctrl+Z`, the map jumps back to before "Collapse all" in one go, as if a big change had been made.
A record holds the folds of the whole map, so every fold that is not a step is taken back silently by the next undo. The
author feels that undoing and redoing every fold is the intuitive rule and wants to try it.

## What Changes

- Every fold or unfold of a node becomes one step of undo and redo: a click, the fold dot, `Space`, `Backspace`, `→`, the node
  menu, a touch, a fold asked by Obsidian's outline, and the unfolding of ancestors by a jump (search, a link, Obsidian asking
  for a line). As for "Expand all" and "Collapse all": the file does not change, a command that folds or unfolds nothing is
  not a step, and the step is kept while the map shows another note.
- "Undo" and "Redo" of such a step bring back the folds and the selection. They do not move the zoom and do not fit the map:
  the selected node is brought into view when it is outside the pane, as after undo of a change of the note. "Expand all" and
  "Collapse all" keep their own rule (the view comes back).
- Folds made during a presentation are steps too and can be undone after it, like "Expand all" and "Collapse all" already.
- A step of folds alone no longer copies the tree: its record holds the folds, the selection and (for the two bulk commands)
  the view. In a note of 8,200 nodes 100 copies of the tree take about 130 MB; folds are far more frequent than edits.
- Limits: up to 100 changes of the note can be undone, as before, and up to 500 steps in all. Folds do not take places
  from the 100 changes; an edit is dropped by folds only once 500 steps have been made after it.
- **Consequence the author accepts by trying this**: a fold made after an undo throws "Redo" away, like any new step, and going
  back to an older edit takes one `Ctrl+Z` for every fold made since.

## Capabilities

### Modified Capabilities

- `keyboard-operations`: every fold is a step of undo; what is still not a step
- `obsidian-integration`: the view after undo of a fold of one node; the outline follows undo and redo of any fold
- `architecture`: the record of a step of folds alone; the limits of the undo records
- `presentation`: every fold made during a presentation can be undone afterwards

## Impact

- `src/editor/history.ts`, `src/editor/state.ts` (at the line limit: code moves out rather than in), `src/editor/editor.ts`,
  `src/ui/mind-map.ts`, `src/ui/parts/commands.ts`; unit tests of the editor, interaction tests (`large-notes`, `outline`,
  `search`, `touch-undo`, `view`), both READMEs, `docs/design-notes.md`, `docs/verification.md`.
- No change to the file format, the settings or the plugin data.
