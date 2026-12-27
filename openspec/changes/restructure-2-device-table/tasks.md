# Tasks

動きは変えない。見つけた不具合と、端末ごとの食い違いは、直さずに `docs/backlog.md` に書く。「確かめ一式」は、`openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 14 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作のテスト、実ノートの完全一致、`node test/compare-builds.cjs origin/main` で前後の控えが同じ）。

## 2. 段 2: 端末の表（PR 2）

- [ ] 2.1 単体テストを先に書く（どの端末にも全部の項目がある。今の値: `design.md` の Decisions 5 の表）
- [ ] 2.2 `src/ui/rules/device.ts`（端末の表と、クラスを決める関数）と `src/obsidian/device.ts`（`Platform` を読むただ 1 つのファイル）を作る
- [ ] 2.3 土台（`Stage`）が、端末の種類の代わりに、その端末の行を部品に見せる。`ui` で端末の種類を比べている所を、行を読む形に置き換える
- [ ] 2.4 `obsidian` で `Platform` を読んでいる所（`view.ts` `menus.ts` `desktop.ts`）を、`device.ts` と端末の表を読む形に置き換える（ヘッダーとペインのメニューの並びは段 3）
- [ ] 2.5 構成の確かめに足す: 端末の種類の文字が出てよい場所、`Platform` を読める場所。それぞれ、破ると失敗することを確かめる
- [ ] 2.5b 段 1 のレビューの残り: 構成の確かめで、`widgets/` が `editor` の層を読めないようにする（設計の表のとおり。今は読んでいる所が無い）。`docs/design-notes.md` の `test/` の行に、抜けている単体テストのファイル（momentum、touch-drag、privacy）を足す
- [ ] 2.6 文書: `docs/design-notes.md`（端末ごとの違いは表を見る）、`AGENTS.md`（端末の違いを足すときの決まり）
- [ ] 2.7 確かめ一式が通る。PR を出し、GitHub Actions が通る
- [ ] 2.8 仕様を同期して、この変更を archive する（Sonnet）。GitHub Actions が全部通ったら、PR をマージする
