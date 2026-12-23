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

### Requirement: ライセンスと作者
プラグインは MIT ライセンスで出す MUST。リポジトリの直下に `LICENSE`（MIT の全文。著作権者は `ug-kitamura`）を置く MUST。`manifest.json` の `author` は `ug-kitamura` にする MUST。ビルドに入れている、ほかの人の物（コード、線画の形）は、名前、著作権の表示、ライセンスの全文を `THIRD-PARTY-NOTICES.md` に書く MUST。ビルドした `main.js` の先頭に、`LICENSE` と `THIRD-PARTY-NOTICES.md` の中身をコメントで入れる MUST。PR と main への push のたびに、GitHub Actions で、ビルドした `main.js` にこの表示が入っていることを確かめる MUST。

#### Scenario: リポジトリのライセンス
- **WHEN** リポジトリの直下を見る
- **THEN** `LICENSE` があり、MIT の全文と「Copyright (c) 2026 ug-kitamura」が書いてある

#### Scenario: 配る物の表示
- **WHEN** ビルドした `main.js` の先頭を見る
- **THEN** Mind Sweeper の MIT の文と、html-to-image と Lucide の著作権の表示とライセンスの文が、コメントで入っている

#### Scenario: 表示が抜けた
- **WHEN** ビルドした `main.js` に、同梱している物の著作権の表示が入っていない
- **THEN** GitHub Actions のワークフローが失敗する

### Requirement: 依存の脆弱性を確かめる
配る物（`main.js`）に入る依存に、既知の脆弱性が無いことを、`npm run check:deps` で確かめられる MUST。PR と main への push のたびに、GitHub Actions でこれを流し、1 件でもあれば、ワークフローを失敗にする MUST。リリースのタグでも流し、失敗したらリリースを作らない MUST。開発にだけ使う依存の脆弱性では、失敗にしない MUST（配る物に入らないため）。

#### Scenario: 脆弱性が無い
- **WHEN** 配る物に入る依存に既知の脆弱性が無い状態で、PR を出す
- **THEN** GitHub Actions の依存の確かめが通る

#### Scenario: 配る物に入る依存に脆弱性
- **WHEN** 配る物に入る依存に、既知の脆弱性が公表される
- **THEN** GitHub Actions のワークフローが失敗し、タグを push してもリリースはできない

#### Scenario: 開発用の依存の脆弱性
- **WHEN** 開発にだけ使う依存に、既知の脆弱性がある
- **THEN** GitHub Actions の依存の確かめは通る

### Requirement: 依存の更新を知らせる
Dependabot で、npm の依存と GitHub Actions の更新を、週に 1 回、PR で知らせる MUST。開発にだけ使う依存の更新は 1 つの PR に、GitHub Actions の更新も 1 つの PR にまとめる MUST。公式の Lint が対応していない TypeScript と ESLint のメジャー更新は、知らせない MUST。Dependabot の PR を自動でマージしない MUST。同梱している依存の版が上がったのに `THIRD-PARTY-NOTICES.md` の版を直していないときは、GitHub Actions のワークフローを失敗にする MUST。

#### Scenario: 開発用の依存の更新
- **WHEN** 開発にだけ使う依存に、新しい版がいくつか出る
- **THEN** 次の週の知らせで、それらをまとめた PR が 1 つできる

#### Scenario: 同梱している依存の更新
- **WHEN** html-to-image の版を上げて、`THIRD-PARTY-NOTICES.md` を直さずに PR を出す
- **THEN** GitHub Actions のワークフローが失敗する

### Requirement: 同梱する依存のライセンスを確かめる
配る物（`main.js`）に入る依存（間接の依存も含む）のすべてについて、ライセンスが許した物（MIT、ISC、BSD-2-Clause、BSD-3-Clause、0BSD、Apache-2.0）であること、`THIRD-PARTY-NOTICES.md` にその名前と版の見出しがあることを、`npm run check:licenses` で確かめられる MUST。PR と main への push のたびに、GitHub Actions でこれを流し、合わない物が 1 つでもあれば、ワークフローを失敗にする MUST。リリースのタグでも流し、失敗したらリリースを作らない MUST。失敗のときは、どの依存の、何が合わないかを出す MUST。開発にだけ使う依存は、見ない MUST（配る物に入らないため）。

#### Scenario: すべて合っている
- **WHEN** 配る物に入る依存がすべて許したライセンスで、`THIRD-PARTY-NOTICES.md` に名前と版の見出しがある
- **THEN** `npm run check:licenses` が通る

#### Scenario: 許していないライセンスの依存
- **WHEN** 配る物に入る依存に、GPL など、許していないライセンスの物を足す
- **THEN** `npm run check:licenses` が失敗し、その依存の名前とライセンスが出る

#### Scenario: 表示が無い、または版が古い
- **WHEN** 配る物に入る依存を足すか、版を上げて、`THIRD-PARTY-NOTICES.md` を直さない
- **THEN** `npm run check:licenses` が失敗し、足りない見出しが出る
