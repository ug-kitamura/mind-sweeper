## ADDED Requirements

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
