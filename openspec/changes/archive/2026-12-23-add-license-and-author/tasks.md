## 1. ファイル

- [x] 1.1 `LICENSE`（MIT、Copyright (c) 2026 ug-kitamura）
- [x] 1.2 `THIRD-PARTY-NOTICES.md`（html-to-image、Lucide、Feather）
- [x] 1.3 `manifest.json` の `author`、`package.json` の `author` と `license`

## 2. ビルド

- [x] 2.1 `esbuild.config.mjs`: `main.js` の先頭に、`LICENSE` と `THIRD-PARTY-NOTICES.md` をコメントで入れる
- [x] 2.2 `.github/workflows/test.yml`: ビルドした `main.js` に表示が入っていることを確かめる

## 3. 文書と確かめ

- [x] 3.1 `README.md` にライセンスの節、`AGENTS.md` に決まり
- [x] 3.2 `npm run lint`、`npm run build`、`npm run test:unit`、`npm run test:e2e`
