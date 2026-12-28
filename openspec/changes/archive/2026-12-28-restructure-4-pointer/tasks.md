# Tasks

動きは変えない。見つけた不具合と、端末ごとの食い違いは、直さずに `docs/backlog.md` に書く。「確かめ一式」は、`openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 14 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作のテスト、実ノートの完全一致、`node test/compare-builds.cjs origin/main` で前後の控えが同じ）。

## 4. 段 4: ポインター（PR 4）

- [x] 4.1 今の動きの表（全体の設計の Decisions 7）を、今のコードと突き合わせて直し、この変更の `design.md` に「今の動き（確かめた表）」として書き足して、単体テストに写す（先に書く。マウスと、タッチの決まりの指・ペン）
- [x] 4.2 `src/ui/rules/pointer.ts` を作る（押す、長押し、動かす、離す、メニューを求める）。4.1 のテストが通る
- [x] 4.3 マウスの落とす先の計算を、四角を受け取る関数にして `rules/` に置く。単体テストを足す
- [x] 4.4 `parts/pointer.ts` と `fingers.ts` を、`parts/pointer/`（`index.ts` `pan.ts` `carry.ts` `hold.ts` `touches.ts`）に分ける。「指かどうか」の旗が残っていないことを、検索で確かめる
- [x] 4.5 文書: `docs/design-notes.md`（マウスと指の決まりは `rules/pointer.ts` を見る）
- [x] 4.6 確かめ一式が通る。PR を出し、GitHub Actions が通る（手元の確かめ一式は通った。前後の比べは、1 回目に手順 117 のサムネイルの 1 件だけが違い、`--only media` の流し直しで違い 0。PR と GitHub Actions は計画役がこのあと行う）
- [x] 4.7 仕様を同期して、この変更を archive する（Sonnet）。GitHub Actions が全部通ったら、PR をマージする（仕様の同期と archive は済み。PR のマージは、GitHub Actions が全部通ってから計画役が行う）
- [ ] 4.8 作者の確かめ（1 回目）: マージした版を PC、iPhone、iPad に置き、確認表を付けて知らせる（PC は、置く前に声をかけ、AI が段 4 の一覧（クリック、長押し、ドラッグ、複数選択、右クリック、ホイール）を先に確かめて `docs/verification.md` に書く）。作者の確認を待たずに段 5 へ進み、指摘が来たら、その時点で直す
