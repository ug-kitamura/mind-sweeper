## Why

本人の要望（2026-12-23 夜、5 点のうち 5）。プラグインを入れるのに要るファイルを、GitHub Actions でまとめて残したい。リリースのタグを付けたときも、自動でビルドして zip にしたい。

今は、ビルドした `main.js` はリポジトリに無く（`.gitignore`）、入れるには手元でビルドするしかない。

## What Changes

- テストのワークフロー（PR と main への push）で、ビルドした 3 ファイル（`main.js` `manifest.json` `styles.css`）を、成果物（artifact）として残す。落とした zip を開くと `mind-sweeper/` のフォルダが出て、そのまま保管庫の `.obsidian/plugins/` に置ける
- バージョンの番号のタグ（`0.2.0` など）を push すると、ビルドとテストをして、GitHub のリリースを作る。リリースには、3 ファイルと、3 ファイルを入れた zip を付ける
- タグと `manifest.json` の `version` が違うときは、リリースを作らずに失敗させる

## Capabilities

### New Capabilities

- `distribution`: ビルドした物の残し方と、リリースの作り方

### Modified Capabilities

（なし）

## Impact

- `.github/workflows/test.yml`（成果物の保存）、新しい `.github/workflows/release.yml`
- `README.md`（入れ方、リリースの出し方）、`AGENTS.md`
- プラグインのコードは変えない
