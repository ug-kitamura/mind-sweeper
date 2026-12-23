## 1. 仕組み

- [x] 1.1 `package.json`: `check:deps`（`npm audit --omit=dev`）
- [x] 1.2 `.github/workflows/test.yml` `release.yml`: `npm run check:deps`
- [x] 1.3 `.github/workflows/test.yml`: html-to-image の版と `THIRD-PARTY-NOTICES.md` を突き合わせる
- [x] 1.4 `.github/dependabot.yml`

## 2. 文書と確かめ

- [x] 2.1 `docs/design-notes.md` の「配る物」の節
- [x] 2.2 `npm run check:deps`、`npm run lint`、`npm run build`、`npm run test:unit`、`npm run test:e2e`
