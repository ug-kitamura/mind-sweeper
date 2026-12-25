## 1. Editor

- [x] 1.1 `editor/history.ts`: `KeptHistory`, taking the records out and putting them back
- [x] 1.2 `editor/state.ts`: `keepHistory()`, `load` with `opts.history` (used only on a reset load with the same text)
- [x] 1.3 Unit tests: continue undo and redo after a reload with the kept history; discard when the text differs; not used on a reload after an outside change

## 2. Screen and Obsidian

- [x] 2.1 `ui/mind-map.ts`: `keepHistory()`, `load` passes `history`
- [x] 2.2 `obsidian/kept-histories.ts`: keep, take, rename, delete, limit of 20
- [x] 2.3 `obsidian/view.ts`, `obsidian/plugin.ts`: store on `onUnloadFile` and `onClose`, hand back in `setViewData`
- [x] 2.4 Interaction tests: same tab and back, Markdown view and back (a new view), changed while away

## 3. Checks and documents

- [x] 3.1 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run test:unit`, `npm run test:e2e`
- [x] 3.2 `docs/design-notes.md` (source layout, the reason), `docs/verification.md` (what only the real Obsidian can tell)
- [x] 3.3 Archive so that it is reflected in `openspec/specs/`
