## 1. Fix

- [x] 1.1 Guard the call of `update()` with `requireApiVersion("1.13.0")`
- [x] 1.2 Record the finding and the rule in `docs/backlog.md` and `docs/design-notes.md`
- [x] 1.3 Lint, build, structure check, unit tests and interaction tests pass

## 2. Release

- [ ] 2.1 "Review branch" on the community dashboard shows no error for this branch
- [ ] 2.2 Raise the version to 0.1.3 (`manifest.json`, `package.json`, `versions.json`), archive this change, tag and release
- [ ] 2.3 Bring the fix into `main`
