## 1. Test first

- [x] 1.1 In `test/e2e/touch-carry.cjs`, the step that holds the root and moves it checks that nothing is marked as lifted once the finger has moved, and after it is lifted (fails before the fix)

## 2. Fix

- [x] 2.1 `firstMove` ends the hold before the pan starts
- [x] 2.2 `docs/backlog.md`: remove the entry; `docs/design-notes.md`: say when the mark of the root ends; `docs/verification.md`: the point to try on a device
- [x] 2.3 Lint, build, structure check, unit tests and interaction tests pass

## 3. Finish

- [x] 3.1 Archive this change
