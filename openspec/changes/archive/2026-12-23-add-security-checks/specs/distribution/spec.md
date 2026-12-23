## ADDED Requirements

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
