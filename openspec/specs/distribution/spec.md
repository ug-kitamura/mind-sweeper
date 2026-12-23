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
