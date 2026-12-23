## ADDED Requirements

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
