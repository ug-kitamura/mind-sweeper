## Why

Obsidian のコミュニティへの登録の準備（本人、2026-12-23「MIT ライセンス」「オープンソースチェック」）。今は、リポジトリに `LICENSE` が無く、`manifest.json` の `author` は空。ビルドした `main.js` には、ほかの人のコード（html-to-image）と線画の形（Lucide）が入っているが、その著作権の表示とライセンスの文が、配る物（`main.js`）に入っていない。MIT と ISC は、どちらも「著作権の表示と許諾の文を、すべての複製に入れること」を条件にしている。

名前は、本人が grill の 4 問目で `ug-kitamura` を選んだ（2026-12-24 1:59）。

## What Changes

- リポジトリの直下に `LICENSE`（MIT。著作権者は `ug-kitamura`）を置く。
- `manifest.json` の `author` と、`package.json` の `author` を `ug-kitamura` に、`package.json` の `license` を `MIT` にする。
- 同梱している物のライセンスの文を `THIRD-PARTY-NOTICES.md` にまとめる（html-to-image、Lucide、Lucide のうち Feather から来た線画）。
- ビルドした `main.js` の先頭に、`LICENSE` と `THIRD-PARTY-NOTICES.md` の中身をコメントで入れる。

## Impact

- 新規: `LICENSE`、`THIRD-PARTY-NOTICES.md`
- `manifest.json`、`package.json`、`esbuild.config.mjs`、`README.md`、`AGENTS.md`
- `.github/workflows/test.yml`: ビルドした `main.js` に表示が入っていることを確かめる
- 仕様: `distribution`
- 動きは変わらない
