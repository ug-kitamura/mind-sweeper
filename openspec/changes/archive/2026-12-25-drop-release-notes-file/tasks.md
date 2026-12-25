## 1. Workflow

- [x] 1.1 `release.yml`: remove the branch that reads `.github/release-notes/<version>.md`
- [x] 1.2 Remove `.github/release-notes/0.1.0.md`
- [x] 1.3 Update `AGENTS.md` and `docs/design-notes.md`

## 2. Checks

- [x] 2.1 The shell of the last step calls the intended command for the two cases (existing release, no release), tried with a stand-in for `gh`
- [x] 2.2 The workflow file parses as YAML; `npm run lint`, `npm run check:privacy`
