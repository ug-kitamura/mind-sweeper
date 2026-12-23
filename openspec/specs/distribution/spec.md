# distribution Specification

## Purpose

ビルドしたプラグインのファイルを、GitHub Actions で残し、タグからリリースを作る。

## Requirements

### Requirement: ビルドした物を残す
PR と main への push のたびに、GitHub Actions でビルドし、プラグインに要る 3 ファイル（`main.js` `manifest.json` `styles.css`）を、1 つの成果物として残す MUST。成果物を落として開くと、`mind-sweeper/` のフォルダの中に 3 ファイルがあり、そのまま保管庫の `.obsidian/plugins/` に置ける MUST。ビルドに失敗したときは、ワークフローを失敗にする MUST。

#### Scenario: PR のビルド
- **WHEN** PR を出す
- **THEN** ワークフローの成果物に `mind-sweeper` があり、中に `mind-sweeper/main.js` `mind-sweeper/manifest.json` `mind-sweeper/styles.css` がある

### Requirement: タグでリリースを作る
バージョンの番号だけのタグ（`0.2.0` の形。`v` を付けない）を push すると、GitHub Actions でビルドとテストをして、そのタグの GitHub のリリースを作る MUST。リリースには、`main.js` `manifest.json` `styles.css` の 3 ファイルと、3 ファイルを `mind-sweeper/` のフォルダに入れた zip（`mind-sweeper-<バージョン>.zip`）を付ける MUST。タグが `manifest.json` の `version` と違うとき、ビルドかテストに失敗したときは、リリースを作らず、ワークフローを失敗にする MUST。

#### Scenario: タグを付ける
- **WHEN** `manifest.json` の `version` を `0.2.0` にしてコミットし、タグ `0.2.0` を push する
- **THEN** リリース `0.2.0` ができ、3 ファイルと `mind-sweeper-0.2.0.zip` が付いている

#### Scenario: 番号が違う
- **WHEN** `manifest.json` の `version` が `0.1.0` のまま、タグ `0.2.0` を push する
- **THEN** ワークフローが失敗し、リリースはできない

### Requirement: Lint
コードの書き方を、Obsidian の公式の ESLint プラグイン（`eslint-plugin-obsidianmd`）の推奨セットで確かめられる MUST。`npm run lint` で、プロジェクトの全体（ソース、`manifest.json`、`package.json`）を確かめる MUST。誤りが 1 つでもあれば、失敗にする MUST。警告は、わざと残した物（非推奨だが代わりの無い API と、古い Obsidian でも出せる設定画面の、合わせて 4 件）だけを許し、それより増えたら失敗にする MUST。PR と main への push のたびに、GitHub Actions で Lint をかけ、失敗したらワークフローを失敗にする MUST。リリースのタグでも、Lint に失敗したらリリースを作らない MUST。わざと残す警告は、その行に理由を書く MUST。ルール全体は切らない MUST（`manifest.json` の説明の書き方の確かめだけは、説明を英語にするときまで外す）。

#### Scenario: 違反のある PR
- **WHEN** `innerHTML` に文字を入れるコードを足して PR を出す
- **THEN** GitHub Actions の Lint が失敗し、どの行のどのルールかが出る

#### Scenario: 違反が無い
- **WHEN** main のコードで `npm run lint` を流す
- **THEN** 誤りは出ず、わざと残した警告 4 件だけが出て、成功で終わる

#### Scenario: タグ
- **WHEN** Lint に失敗するコードにリリースのタグを付ける
- **THEN** ワークフローが失敗し、リリースはできない

#### Scenario: 警告が増えた
- **WHEN** 非推奨の API を、新しい所で使って PR を出す
- **THEN** 警告が 5 件になり、GitHub Actions の Lint が失敗する
