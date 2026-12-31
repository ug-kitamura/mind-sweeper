# Tasks

- [ ] 1 `editor`: the first line of a node, and the shown node of a line (`shownNodeAtLine`); unit tests (a line inside a block, a line before the first node, folded ancestors, the first line and the root)
- [ ] 2 `ui`: `MindMap.selectedLine()` and `MindMap.showNoteLine(line)` (same node: nothing; another node: select, and center when a view was remembered); the command that selects lives in `parts/commands.ts`
- [ ] 3 `obsidian`: `note-place.ts` (the current line of a note: reading view, cursor on screen, cursor out of sight, no `cm`); `showMarkdown` passes `{ line }`; `showMindmap` reads the line and calls `MindMapView.showNoteLine`; the file menu carries the place only for the note shown in the pane
- [ ] 4 The test harness: a note pane with a mode, a cursor, a scroll position and the line it was asked to show
- [ ] 5 Interaction tests: map to note (a list item, a heading, the root, several selected, an input in progress); note to map (the cursor's node, a node in a folded branch, the same node keeps the view, another node is centered at the same zoom, a note opened for the first time, the cursor out of sight, the reading view, the properties); the folds and the file never change
- [ ] 6 `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`
- [ ] 7 Checks pass (`lint`, `build`, `check:structure`, unit tests, interaction tests)
- [ ] 8 Sync the specs and archive this change (`validate --strict` keeps one warning: "Saving the view state" was longer than 500 characters before this change)
