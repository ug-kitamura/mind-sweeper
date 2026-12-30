## 1. Tests first

- [x] 1.1 Unit test: `helpColumns` for desktop (3 and 3) and a tablet (5 and 4), and the order
- [x] 1.2 Interaction tests: the help has two columns side by side when wide and one when narrow; the root carries `is-searching` only while the bar shows; the edit box is measured by its button

## 2. Change

- [x] 2.1 `src/ui/rules/help.ts`: `helpColumns`; `src/ui/widgets/help-dialog.ts`: two column boxes
- [x] 2.2 `src/ui/parts/search-controller.ts`: `is-searching`
- [x] 2.3 `styles.css`: the help body, the panel rule, the edit box
- [x] 2.4 `test/check-structure.mjs`: the three features are refused
- [x] 2.5 Pictures before and after are the same (help on desktop, a tablet and a phone; the three buttons; the panel under the search bar)
- [x] 2.6 `docs/backlog.md`, `docs/design-notes.md`, `docs/verification.md`
- [x] 2.7 Lint, build, structure check, unit tests and interaction tests pass

## 3. Finish

- [x] 3.1 Archive this change
