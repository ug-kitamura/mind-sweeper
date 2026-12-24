## 1. 仕組み

- [x] 1.1 `test/check-licenses.mjs` と `package.json` の `check:licenses`
- [x] 1.2 `.github/workflows/test.yml` `release.yml` で流す（版の突き合わせのステップは、これに置き換える）

## 2. 文書と確かめ

- [x] 2.1 `docs/design-notes.md` の「配る物」の節
- [x] 2.2 通る場合と、失敗する場合（版が違う、ライセンスが許した物でない）を、手で確かめる
- [x] 2.3 `npm run check:licenses`、`npm run check:deps`、`npm run lint`、`npm run build`、`npm run test:unit`
