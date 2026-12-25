## 1. Rules

- [x] 1.1 Write `test/check-privacy.mjs` (rules, allow marker, modes: tracked files, staged, message file, commit range, pull request text)
- [x] 1.2 Add unit tests for the rules (`test/privacy.test.ts`)
- [x] 1.3 Add `check:privacy` to `package.json` and make the current tree pass

## 2. Hooks

- [x] 2.1 Add `.githooks/pre-commit` and `.githooks/commit-msg`
- [x] 2.2 Add `test/install-hooks.mjs` and the `prepare` script
- [x] 2.3 Try the hooks in a real commit (blocked and allowed cases)

## 3. GitHub Actions

- [x] 3.1 Add `.github/workflows/privacy.yml` (files, commit messages of the pull request, title and description)
- [x] 3.2 Add the file check to `release.yml`

## 4. Documents

- [x] 4.1 `AGENTS.md`: the AI review rule, the command, the hook note
- [x] 4.2 `docs/design-notes.md`: reasons and limits

## 5. Finish

- [x] 5.1 Run lint, build, structure check and both test suites
- [x] 5.2 Archive the change
