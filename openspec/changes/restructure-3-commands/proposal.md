# Proposal

## Why

組み替え `restructure-input-and-devices`（スマホと iPad の対応で散らばった「端末の違い」と「入力手段の違い」を表にまとめる。6 段）の、段 3。全体の動機、作者の決定、設計は、その変更の `proposal.md` と `design.md` にある（archive 済み。`openspec/changes/archive/2026-12-27-restructure-input-and-devices/`）。作者の決定（2026-12-28）で、段ごとに 1 つの変更にして、段の PR をマージするときに仕様を同期して archive する。

## What Changes

- キー、メニュー、ボタン、Obsidian のコマンドから始められる操作を 1 つの表（`src/ui/rules/commands.ts`）に持ち、メニューとボタンは並びの表（`src/ui/rules/surfaces.ts`）から作る。`editor` に書けるのはコマンド係だけにする。`obsidian/view.ts` を分ける。
- 動きは変えない。DOM、今あるクラス名、文言、Obsidian のコマンドの id はそのまま。
- 設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 3、4、6、10、11、12（6）。始めるときに、そのときの main と突き合わせて、この変更の `design.md` に直す所を書く。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `architecture`: 要件を足す（One command catalog、Menus and buttons are lists of commands、One screen part writes to the editor）。

## Impact

- `src/ui/` と `src/obsidian/`、単体テスト、`test/check-structure.mjs`、`docs/design-notes.md`、`AGENTS.md`。細目は `tasks.md`。
