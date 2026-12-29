## 1. Records (editor)

- [ ] 1.1 `editor/history.ts`: a record can be marked as a step of folds alone and can carry the view (type declared here; the editor does not read it); `undo` and `redo` pass the mark on to the record they push
- [ ] 1.2 `setAllCollapsed(collapsed, view)`: take the record before, push it only when a fold changed, leave "Redo" alone otherwise; works in view-only mode; moved out of `state.ts` (500 lines) to `editor.ts`
- [ ] 1.3 `undo(view)` / `redo(view)`: the record pushed carries the view handed in; after a step of folds alone notify `{ tree, restored, folds }` with the recorded view and without `content`; other steps as today
- [ ] 1.4 `EditorChange`: one field for the view to put back (null otherwise); a restored record never leaves `hidden` set outside view-only mode
- [ ] 1.5 Unit tests in `test/editor.test.ts`: undo and redo of both commands (folds, selection, several selected), no step when nothing changes and "Redo" kept, the notifications (no `content`), the view handed back, a bulk step between edits, a single fold still not a step, a press in view-only mode undone after leaving it (no `hidden` left), the kept history with a bulk step, the limit

## 2. Screen (ui)

- [ ] 2.1 `ui/parts/commands.ts`: hand `viewport.getViewState()` to `setAllCollapsed`, `undo` and `redo`
- [ ] 2.2 `ui/parts/viewport.ts`, `ui/ports/parts.ts`: a method that sets the view to restore on the next fitting layout
- [ ] 2.3 `ui/mind-map.ts` `onEditorChange`: when a notification hands a view back, ask for a fitting layout (the wait of "Expand all") and restore that view; otherwise `layout.show(selected)` as today
- [ ] 2.4 Interaction tests: the view and the folds after undo and redo of both commands (zoom and center as before; no frame at another zoom; after moving the view; without animation), "Undo" enabled in the background menu and the pane's menu and on the mobile buttons after a bulk press, from every entry, during and after a presentation, the outline following (`test/e2e/outline.cjs`), no save asked, another note in the same tab and back

## 3. Documents

- [ ] 3.1 `README.md`, `README.ja.md`: one sentence where undo is explained
- [ ] 3.2 `docs/design-notes.md` (the reasons of `design.md`, "Source layout", the flow of a command), `docs/verification.md` (a new item for the real Obsidian), the header comment of `editor/state.ts`

## 4. Checks

- [ ] 4.1 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run check:privacy`, `npm run test:unit`, `npm run test:e2e`
- [ ] 4.2 `openspec validate undo-bulk-folds --strict`
- [ ] 4.3 A trial build checked in the real Obsidian on a PC (the item of `docs/verification.md`)
- [ ] 4.4 Archive
