# Tasks

- [x] 1 Rule: `src/domain/link-targets.ts` (the number of places, the order with nothing typed, the order with something typed), with unit tests in `test/domain.test.ts`
- [x] 2 `src/obsidian/link-suggestions.ts` uses `getFiles()`, the rule and `linkTo` (shared with `src/obsidian/file-import.ts`); the extension is shown for files that are not notes
- [x] 3 `src/ui/parts/link-suggest.ts`: a `!` right before the `[[` is not doubled; the second limit of 8 is removed
- [x] 4 Wording: the help in both languages (`helpLink`), the comments in `src/ui/ports/host.ts`
- [x] 5 Interaction tests in `test/e2e/editing.cjs`, harness (`getFiles`, files that are not notes)
- [x] 6 Documents: `README.md` and `README.ja.md` (the editing section, the key table, "Files and network use"), `docs/design-notes.md`, `docs/verification.md`
- [x] 7 Lint, build, structure check, unit tests and interaction tests pass; the time of one key with 20,000 files is measured
- [x] 8 First review and check by hand
- [x] 9 Long names wrap; the list stays off the line being typed and scrolls when there is little room, with interaction tests (desktop, phone, wheel, `↓`)
- [x] 10 `linkTo` never gives an empty link text, with a test of the Markdown link form; test of an image chosen inside `![[]]`
- [x] 11 Documents for 9 and 10: `docs/design-notes.md`, `docs/verification.md`, `docs/backlog.md` (names with `#` and the like)
- [x] 12 Checks pass again; second review
- [x] 13 Sync the specs and archive this change
