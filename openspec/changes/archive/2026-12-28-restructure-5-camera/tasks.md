# Tasks

動きは変えない。見つけた不具合と、端末ごとの食い違いは、直さずに `docs/backlog.md` に書く。「確かめ一式」は、`openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 14 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作のテスト、実ノートの完全一致、`node test/compare-builds.cjs origin/main` で前後の控えが同じ）。

## 5. 段 5: カメラ（PR 5）

- [x] 5.1 今の計算（全体表示、ある点を中心にした拡大、見える所へ寄せる、中央に置く、画面のキーボードを除いた高さ）の結果と、自動の動きの止め方を、単体テストに写す（先に書く）
- [x] 5.2 `src/ui/rules/camera.ts` を作る（計算と、止める決まりの表）。5.1 のテストが通る
- [x] 5.3 `parts/viewport.ts` が、表を通してだけ自動の動きを止める形にする。動きを直接止める代入が残っていないことを、検索で確かめる
- [x] 5.4 文書: `docs/design-notes.md`
- [x] 5.5 確かめ一式が通る。PR を出し、GitHub Actions が通る（手元の確かめ一式は通った。前後の比べは 185 手順で違い 0。PR と GitHub Actions は計画役がこのあと行う）
- [x] 5.6 仕様を同期して、この変更を archive する（Sonnet）。GitHub Actions が全部通ったら、PR をマージする（仕様の同期と archive は済み。PR のマージは、GitHub Actions が全部通ってから計画役が行う）
