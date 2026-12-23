## ADDED Requirements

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
