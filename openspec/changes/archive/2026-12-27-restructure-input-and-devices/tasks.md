# Tasks

どの段も、動きは変えない。見つけた不具合と、端末ごとの食い違いは、直さずに `docs/backlog.md` に書く。「確かめ一式」は、`design.md` の Decisions 14 の 1〜5（Lint、ビルド、構成の確かめ、単体テスト、操作のテスト、実ノートの完全一致、PC・タブレット・スマホの画面の比べ）。0.2.0 を公開する前に行う（作者、2026-12-27）。

## 0. 提案

- [x] 0.1 今のコード（PR 49 の f5207e3）を読んで、提案、設計、仕様 `architecture` の差分、この一覧を書く
- [x] 0.2 作者の決定 4 つ（拡張性の軸、範囲、時期、実機の確かめの回数）を、提案と設計に写す
- [x] 0.3 作者の承認をもらう（2026-12-27。時期は「0.2.0 の前」に変わった）

## 1. 段 1: 下ごしらえ（PR 1）

- [x] 1.1 始めるときの main で数え直す（ファイルと行数、端末の種類を比べる所、手で配線している操作、`editor` を直接書き換える所、操作のテストの件数と分け目）。`design.md` の Context、端末の表（Decisions 5）、ファイルの割り振り（Decisions 11）と、この一覧を直す。設計を大きく変える所があれば、始める前に作者に知らせる
- [x] 1.2 組み替えの前後のソースを比べる道具を `test/` に足す（`design.md` の Decisions 14 の 5: `E2E_SNAPSHOT`、`E2E_SRC`、`test/compare-builds.cjs`。手順が終わるたびに、Markdown、DOM の形、全部の要素の位置と大きさ、開いたメニューの中身を控える）。テストの土台の `Menu` が、絵・区切り・節も記録するようにする（手順は変えない）。同じソースどうしで「同じ」と出ること、わざと 1 か所変えたソースで「違う」と出ることを確かめる。揺れる手順と、比べから外した項目を `design.md` に書く
- [x] 1.3 操作のテストを、`test/e2e.cjs`（流す係）、`test/e2e/tools.cjs`（いくつもの機能が使う道具）、`test/e2e/` の機能ごとのファイルに分ける（`design.md` の Decisions 13）。分ける前後で、手順の名前の並びと中身が同じことを、`test/e2e-steps.cjs` で比べる。`node test/e2e.cjs --only <機能>` で、その機能だけが流れることを確かめる
- [x] 1.4 `src/ui/rules/` を作り、画面を使わない表と計算（`keymap.ts` `i18n.ts` `notices.ts` `momentum.ts` `touch-drag.ts`、`help.ts` の表）を移す（中身は変えない）。`Translate` の型を文言の表の隣へ移す。`tsconfig.core.json` の対象に `src/ui/rules/` を足し、そこに `document` を書くとビルドが失敗することを確かめる
- [x] 1.5 `src/ui/widgets/` を作り、小さな画面の道具（`palette.ts` `search-bar.ts` `viewer.ts` `text-field.ts` `dom.ts` `icon-svg.ts` `export-image.ts`、ヘルプのモーダル）を移す（中身は変えない）
- [x] 1.6 `src/ui/ports.ts` を、外に頼む物（`ports/host.ts`）と、部品どうしの物（`ports/parts.ts`）に分ける
- [x] 1.7 構成の確かめに足す: `rules/` が読める物、`widgets/` が読めない物、フォルダになった部品の中のファイルを読める場所。それぞれ、破ると失敗することを確かめる
- [x] 1.8 文書: `docs/design-notes.md` の「Source layout」、`AGENTS.md` の「Layout」と「Working rules」（キーの表の場所、3 つの置き場所）、`AGENTS.md` の「Commands」（操作のテストの選び方）
- [x] 1.9 確かめ一式が通る。PR を出し、GitHub Actions が通る（確かめ一式は 2026-12-27 に手元で通った。実ノートの完全一致は、リポジトリの Markdown 362 件で見た。PR と GitHub Actions は、archive のあとに計画役が行う）
- [x] 1.10 仕様を同期して、この変更を archive する（Sonnet）。GitHub Actions が全部通ったら、PR をマージする（マージは、archive のあとに計画役が行う）

## Workflow follow-up

- 段 2〜6 は、段ごとの変更（`restructure-2-device-table` `restructure-3-commands` `restructure-4-pointer` `restructure-5-camera` `restructure-6-finish`）で進める。段の PR をマージするときに、その段の仕様を同期して archive する（作者、2026-12-28）。
- 段 6 の最後まで、止めずに進める。各段の PR は、テストが全部通ったら AI がマージする。通らないときは、原因を見つけ、別のやり方をその段の提案に書いてから、実装し直す（作者、2026-12-28）。
- 段の PR が開いている間は、ほかの変更で `src/` `styles.css` `test/e2e/` を触らない。
- 実物の Obsidian での AI の確かめは、版を置く段 4 と段 6 で行う。AI が PC の Obsidian を操作する前に、スレッドで声をかける（操作の間は、作者が PC を使えない）。
- iPhone と iPad への試しのビルドの置き方は、その時点の決まりに従う。
- 段ごとに、見込みと実際（時間、見つけた事）を報告する。
- AI の役の分け方（作者、2026-12-27）: 段ごとの設計と作業の一覧は Fable、実装は Opus、レビュー・archive・そのほかは Sonnet（どれも effort は high）。
