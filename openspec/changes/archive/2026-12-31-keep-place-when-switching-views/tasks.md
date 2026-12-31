# Tasks

- [x] 1 `editor`: the first line of a node, and the shown node of a line (`shownNodeAtLine`); unit tests (a line inside a block, a line before the first node, folded ancestors, the first line and the root)
- [x] 2 `ui`: `MindMap.leaveForNote()` and `MindMap.arriveFromNote(line)` (same node: nothing; another node: select, and center when a view was remembered); the command that selects lives in `parts/commands.ts`
- [x] 3 `obsidian`: `note-places.ts` (the current line of a note: reading view, cursor on screen, cursor out of sight, a blank line at the top, no `cm`, the end of a note in the reading view); `showMarkdown` passes `{ line }`; `showMindmap` reads the line and calls `MindMapView.arriveFromNote`; the file menu carries the place only for the note shown in the pane
- [x] 4 The test harness: a note pane with a mode, a cursor, a scroll position and the line it was asked to show
- [x] 5 Interaction tests: map to note (a list item, a heading, the root, several selected, an input in progress); note to map (the cursor's node, a node in a folded branch, the same node keeps the view, another node is centered at the same zoom, a note opened for the first time, the cursor out of sight, the reading view, the properties); the folds and the file never change
- [x] 6 `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`
- [x] 7 Checks pass (`lint`, `build`, `check:structure`, unit tests, interaction tests)
- [x] 8 Sync the specs and archive this change (`validate --strict` keeps one warning: "Saving the view state" was longer than 500 characters before this change)
