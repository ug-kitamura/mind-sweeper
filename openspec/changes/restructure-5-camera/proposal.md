# Proposal

## Why

組み替え `restructure-input-and-devices`（スマホと iPad の対応で散らばった「端末の違い」と「入力手段の違い」を表にまとめる。6 段）の、段 5。全体の動機、作者の決定、設計は、その変更の `proposal.md` と `design.md` にある（archive 済み。`openspec/changes/archive/2026-12-27-restructure-input-and-devices/`）。作者の決定（2026-12-28）で、段ごとに 1 つの変更にして、段の PR をマージするときに仕様を同期して archive する。

## What Changes

- ビューの計算（全体表示、拡大の中心、見える所へ寄せる、中央に置く）を、画面を使わない関数（`src/ui/rules/camera.ts`）にする。ビューの自動の動きを何が止めるかを、1 つの表に書く。
- 動きは変えない。DOM、今あるクラス名、文言、Obsidian のコマンドの id はそのまま。
- 設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 9。始めるときに、そのときの main と突き合わせて、この変更の `design.md` に直す所を書く。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `architecture`: 要件を足す（Automatic view motions are stopped through one table）。

## Impact

- `src/ui/` と `src/obsidian/`、単体テスト、`test/check-structure.mjs`、`docs/design-notes.md`、`AGENTS.md`。細目は `tasks.md`。
