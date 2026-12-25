## 1. versions.json

- [x] 1.1 Add `versions.json` with the entry for the current version
- [x] 1.2 Add `test/check-versions.mjs` and `npm run check:versions`
- [x] 1.3 Run it in `.github/workflows/test.yml` and `.github/workflows/release.yml`
- [x] 1.4 Mention `versions.json` in the release steps of `AGENTS.md`

## 2. Checks

- [x] 2.1 The check passes now, and fails for a missing entry, a different `minAppVersion` and a different `package.json` version
- [x] 2.2 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run check:privacy`, `npm run test:unit`
