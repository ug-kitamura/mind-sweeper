## 1. Editor

- [x] 1.1 `domain/tree.ts`: `adoptNumbers` (node numbers only, by position)
- [x] 1.2 `editor/history.ts`, `editor/state.ts`: `KeptHistory.root`; `load` carries the numbers over when it uses the history
- [x] 1.3 Unit test: after a load with the kept history, the node numbers are those from before leaving, and stay the same across undo

## 2. Screen

- [x] 2.1 Interaction test: after coming back, undo keeps the elements of unaffected nodes (they are not created again)

## 3. Checks and documents

- [x] 3.1 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run test:unit`, `npm run test:e2e`
- [x] 3.2 `docs/design-notes.md`, `docs/verification.md`
- [x] 3.3 Archive so that it is reflected in `openspec/specs/`
