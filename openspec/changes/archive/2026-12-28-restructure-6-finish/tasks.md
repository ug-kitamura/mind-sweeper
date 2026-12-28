# Tasks

動きは変えない。見つけた不具合と、端末ごとの食い違いは、直さずに `docs/backlog.md` に書く。「確かめ一式」は、`openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 14 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作のテスト、実ノートの完全一致、`node test/compare-builds.cjs origin/main` で前後の控えが同じ）。

## 6. 段 6: 仕上げ（PR 6）

- [x] 6.0 画面の控え（`test/e2e-snapshot.cjs`）に、計算済みのスタイル（色、影、透明度、`::before` と `::after`）を足す。今の控えは、色だけの違いを見つけられない
- [x] 6.1 `styles.css`: 見た目を変えずにできる整理（ボタンの土台を 1 か所に書く、など）を試す。画面の比べが完全に同じ物だけを入れ、ほかは `docs/backlog.md` に書く
- [x] 6.2 500 行の上限に近いファイルを見直す（役目が 2 つ混ざっていないか）
- [x] 6.3 文書: `docs/design-notes.md` の「Source layout」を今の形に合わせる。`AGENTS.md` を小さいまま直す。見つけた不具合と食い違い（`mind-sweeper-touch` と `mind-sweeper-mobile` が同じ意味、など）を `docs/backlog.md` に書く
- [x] 6.4 確かめ一式が通る（見直しで実行。GitHub Actions は、PR を出す計画役が確かめる）
- [x] 6.5 仕様を同期して、この変更を archive する（足す決まりが無ければ、仕様は変えずに archive する）。仕様 `architecture` の Purpose の文に、足した決まり（コマンドの表、端末の表、ポインターの決まり）を書き足す。GitHub Actions が全部通ったら、PR をマージする（仕様の同期、archive、Purpose は見直しで済ませた。PR、GitHub Actions、マージは計画役が行う）
- [ ] 6.6 作者の確かめ（2 回目）: マージした版を PC、iPhone、iPad に置いて知らせる（PC は、置く前に声をかけ、AI が明るいテーマと暗いテーマを先に確かめて `docs/verification.md` に書く）。作者が、PC の日本語入力と、iPhone・iPad の全体を見る
