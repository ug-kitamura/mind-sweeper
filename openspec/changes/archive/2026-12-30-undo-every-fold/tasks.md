## 1. Editor

- [x] 1.1 A light record for a step of folds alone (folded ids, selection, kind, view) beside the full record; `History` asks for the current state in the form of the record it takes; taking and applying it lives outside `state.ts` (line limit)
- [x] 1.2 `toggleFold`, `setHeadingFolds`, a remembered `revealAndSelect` that unfolded something, and `setAllCollapsed` record a light step, only when a fold changed; view-only mode included
- [x] 1.3 Undo and redo of a light step: folds and selection back, notification `{tree, restored, folds}` plus the view and the mark of a fitting step only for the two bulk commands; no `content`
- [x] 1.4 Limits: 100 full records, 500 records in all, oldest dropped
- [x] 1.5 Kept history: dropped instead of adopted if the tree read from the same text is ever not the same tree; ids a light record names that are not in the tree are skipped

## 2. Screen

- [x] 2.1 `MindMap.onEditorChange`: fit and return the view only for undo and redo of a step that fitted the view; any other restored state shows the selected node as after undo of an edit
- [x] 2.2 Nothing else in `src/ui` decides about undo of folds; the commands part hands the view over only for the two bulk commands, as today

## 3. Tests

- [x] 3.1 Unit tests of the editor: each entry (toggle, outline, jump, bulk), order with edits, redo, a fold after an undo, nothing recorded when nothing changed, view-only mode, the limits, kept history, no tree in a light record
- [x] 3.2 Interaction tests: the scenarios of the four spec deltas (every way of folding, folds after "Collapse all" one at a time, the zoom staying, the view moved away, a jump, the outline, a presentation, touch "Undo" turning dark after a fold), and a large note (time of one fold and of its undo)
- [x] 3.3 The existing tests of `undo-bulk-folds` still pass, changed only where they said that a fold of one node is not a step

## 4. Documents and checks

- [x] 4.1 Both READMEs together (one sentence where undo is explained), `docs/design-notes.md` (the rule, the light record, the limits; the paragraph of `undo-bulk-folds` brought up to date), `docs/verification.md` (item 44 extended or a new item: what to check in the real Obsidian)
- [x] 4.2 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run check:privacy`, `npm run test:unit`, the interaction tests
- [x] 4.3 A trial build tried by the author in the real Obsidian on a PC
- [x] 4.4 Archive
