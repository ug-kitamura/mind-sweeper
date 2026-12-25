## 1. Count (domain, editor)

- [x] 1.1 `domain/kinds.ts`: `kindChanges` takes the kinds pasted nodes had when copied
- [x] 1.2 `editor/state.ts`: `mutate` and `commit` pass them. `editor/editor.ts`: `paste` collects them for what was copied or cut in a map
- [x] 1.3 Unit tests: cut and paste a heading on a bullet, copy and paste, a paste that keeps the kind, text from another app, undo

## 2. Screen

- [x] 2.1 Interaction test: `Ctrl+X` on a heading and `Ctrl+V` on a bullet shows the notice; a paste that keeps the kind shows none

## 3. Documents

- [x] 3.1 `docs/design-notes.md`: how pasted nodes are counted
- [x] 3.2 Lint, build, structure check, both test suites; archive
