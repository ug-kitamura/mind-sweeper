## 1. Records (editor)

- [x] 1.1 `editor/history.ts`: a record can be marked as a step of folds alone and can carry the view (type declared here; the editor does not read it); `undo` and `redo` pass the mark on to the record they push
- [x] 1.2 `setAllCollapsed(collapsed, view)`: take the record before, push it only when a fold changed, leave "Redo" alone otherwise; works in view-only mode; moved out of `state.ts` (500 lines) to `editor.ts`
- [x] 1.3 `undo(view)` / `redo(view)`: the record pushed carries the view handed in; after a step of folds alone notify `{ tree, restored, folds }` with the recorded view and without `content`; other steps as today
- [x] 1.4 `EditorChange`: one field for the view to put back (null otherwise); a restored record never leaves `hidden` set outside view-only mode
- [x] 1.5 Unit tests in `test/editor.test.ts`: undo and redo of both commands (folds, selection, several selected), no step when nothing changes and "Redo" kept, the notifications (no `content`), the view handed back, a bulk step between edits, a single fold still not a step, a press in view-only mode undone after leaving it (no `hidden` left), the kept history with a bulk step, the limit

## 2. Screen (ui)

- [x] 2.1 `ui/parts/commands.ts`: hand `viewport.getViewState()` to `setAllCollapsed`, `undo` and `redo`
- [x] 2.2 `ui/parts/viewport.ts`, `ui/ports/parts.ts`: a method that sets the view to restore on the next fitting layout
- [x] 2.3 `ui/mind-map.ts` `onEditorChange`: when a notification hands a view back, ask for a fitting layout (the wait of "Expand all") and restore that view; otherwise `layout.show(selected)` as today
- [x] 2.4 Interaction tests: the view and the folds after undo and redo of both commands (zoom and center as before; no frame at another zoom; after moving the view; without animation), "Undo" enabled in the background menu and the pane's menu and on the mobile buttons after a bulk press, from every entry, during and after a presentation, the outline following (`test/e2e/outline.cjs`), no save asked, another note in the same tab and back

## 3. Documents

- [x] 3.1 `README.md`, `README.ja.md`: one sentence where undo is explained
- [x] 3.2 `docs/design-notes.md` (the reasons of `design.md`, "Source layout", the flow of a command), `docs/verification.md` (a new item for the real Obsidian), the header comment of `editor/state.ts`

## 3b. Second cycle (after the review)

- [x] 3b.1 A handed-back view that is still waiting is dropped when a later undo or redo of a step of folds alone hands none back (not by an edit, and not the view of a note being loaded); interaction test with a slow renderer ("Expand all", `Ctrl+Z`, `Ctrl+Shift+Z` within the wait)
- [x] 3b.2 A bulk press in view-only mode records no view; interaction test of the view after the presentation
- [x] 3b.3 `restore` keeps the root's current title; unit tests (an edit and a bulk step undone after `setRootTitle`, and with a kept history after a rename); interaction test for the bulk step
- [x] 3b.4 Test gaps: the selected node brought into view when no view comes back (screen), the waiting view dropped by a bulk press (`fitOnLayout`), several selected nodes painted again after the undo (screen), "Expand all" in the tablet scenario of the presentation
- [x] 3b.5 All checks of 4.1 and 4.2 again

## 3c. Third cycle (after the second review)

- [x] 3c.1 `ui/mind-map.ts`: every undo or redo of a bulk step asks for the fitting layout with the wait; without a view, also `layout.show(selected)`, so the node is brought into view in that layout after the first-opening fit
- [x] 3c.2 Interaction tests on a long note with tables and code and a node far down selected: the press during a presentation undone after it, and the press while a fit is waiting undone; the selected node inside the pane after the drawing settles (also with a slow renderer), the zoom between the limits of a first opening; the existing tests of the unknown view updated to the new rule
- [x] 3c.3 A test that fails without `handedBack = null` in `Viewport.reset` (a view handed back while the pane is hidden, then another note is loaded), if it can be written on the harness; otherwise say why
- [x] 3c.4 `docs/design-notes.md`, item 44 of `docs/verification.md`
- [x] 3c.5 All checks of 4.1 and 4.2 again

## 4. Checks

- [x] 4.1 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run check:privacy`, `npm run test:unit`, `npm run test:e2e`
- [x] 4.2 `openspec validate undo-bulk-folds --strict`
- [ ] 4.3 A trial build checked in the real Obsidian on a PC (the item of `docs/verification.md`)
- [ ] 4.4 Archive
