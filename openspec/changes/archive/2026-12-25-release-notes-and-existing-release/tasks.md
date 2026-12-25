## 1. Workflow

- [x] 1.1 `release.yml`: attach the files to an existing release instead of failing
- [x] 1.2 `release.yml`: use `.github/release-notes/<version>.md` when it exists, generated notes otherwise
- [x] 1.3 Add `.github/release-notes/0.1.0.md`
- [x] 1.4 Update the release steps in `AGENTS.md` and the note in `docs/design-notes.md`

## 2. Checks

- [x] 2.1 The shell of the last step runs as intended for the three cases (existing release, notes file, no notes file), tried with a stand-in for `gh`
- [x] 2.2 `npm run lint`, `npm run check:privacy`; the workflow file parses as YAML
