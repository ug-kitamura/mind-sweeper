## 1. Rule

- [x] 1.1 `src/domain/folds.ts`: `LARGE_NOTE_NODES`, `foldForFirstOpening`; unit tests in `test/domain.test.ts`
- [x] 1.2 `src/editor/state.ts`: `load` applies the rule when nothing is remembered and tells whether it folded; unit tests in `test/editor.test.ts`

## 2. Remembering and the screen

- [x] 2.1 `src/obsidian/stored-data.ts`: an empty list is kept; `src/obsidian/view.ts`: remember after the first load
- [x] 2.2 `src/ui/mind-map.ts`: fit as a first opening and show the message; wording in `src/ui/rules/i18n.ts` (en, ja)
- [x] 2.3 Interaction tests in `test/e2e/large-notes.cjs` (first opening of a large note, reopening after "Expand all", a small note)
- [x] 2.4 Measure counting and the first opening at several sizes; write the numbers in `docs/design-notes.md`
- [x] 2.5 `docs/design-notes.md`, `docs/verification.md`
- [x] 2.6 Lint, build, structure check, unit tests and interaction tests pass

## 3. Finish

- [ ] 3.1 The author tries a trial build with the large note in the real Obsidian and confirms the threshold, the message and "no setting"
- [ ] 3.2 Archive this change
