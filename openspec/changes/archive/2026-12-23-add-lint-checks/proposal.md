## Why

本人の要望（2026-12-23 深夜〜12-24）。Obsidian のコミュニティへの登録を視野に、コードの書き方を機械で確かめたい。「今あるものは直して、今後の分は自動で気づける仕組みにしたい」。

- Obsidian のコミュニティの自動審査は、公式の ESLint プラグイン（`eslint-plugin-obsidianmd`）と同じ目でコードを見る。今のコードをその推奨セットにかけると、誤り 55・警告 34
- 多いのは、Electron まわりの型なし（`any`）、`innerHTML`、非推奨の API

## What Changes

- ESLint を入れる。ルールは `eslint-plugin-obsidianmd` の推奨セット（ESLint の基本、typescript-eslint の型つきのルール、Obsidian のルールを含む）
- `npm run lint` を足す。誤りが 1 つでもあるか、警告が、わざと残した 4 件より多ければ、失敗にする
- 今ある誤り 55 件を、すべて直す。警告は 34 件を 4 件に減らす。残す 4 件は、わざと使っている物（日本語入力を見分ける `keyCode` 1、入力欄の「元に戻す」に残すための `execCommand` 2、Obsidian 1.13 より前でも出せる設定画面 1）。公式の設定は、これらのルールを行のコメントで切ることを許していないので、警告のまま残し、数で止める
- GitHub Actions のテスト（PR と main への push）とリリースのワークフローに、Lint を足す。Lint に失敗したら、ワークフローを失敗にする
- TypeScript を 7 から 6 に下げる（typescript-eslint が 7 に対応していない）
- `manifest.json` の `minAppVersion` を 1.5.7 に上げる（使っている `View.scope` が 1.5.7 から）
- コミット前フックは入れない（本人に、1 つだけなら GitHub Actions と答えた。AGENTS.md に、コミット前に `npm run lint` を流す決まりを書く）

## Capabilities

### New Capabilities

（なし）

### Modified Capabilities

- `distribution`: PR と main への push、リリースの前に、Lint をかける

## Impact

- `package.json` `eslint.config.mjs` `.github/workflows/test.yml` `.github/workflows/release.yml` `manifest.json`
- `src/` の全体（動きは変えない。書き方だけ）
- `README.md` `AGENTS.md`
