# Proposal

## Why

組み替え `restructure-input-and-devices`（スマホと iPad の対応で散らばった「端末の違い」と「入力手段の違い」を表にまとめる。6 段）の、段 3 の後半（前半は `restructure-3-commands`）。全体の動機、作者の決定、設計は、その変更の `proposal.md` と `design.md` にある（archive 済み。`openspec/changes/archive/2026-12-27-restructure-input-and-devices/`）。作者の決定（2026-12-28）で、段ごとに 1 つの変更にして、段の PR をマージするときに仕様を同期して archive する。

## What Changes

- `ui` の部品に見せる `editor` を読み取り専用の型にして、`editor` に書けるのを、まとめ役とコマンド係だけにする（入力欄の部品は、入力の始まりと終わりだけ）。入力中の欄の片付け、見える所へ寄せる、画面の更新を、コマンド係の 1 か所にする。
- 動きは変えない。DOM、今あるクラス名、文言、Obsidian のコマンドの id はそのまま。
- 設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 6、12（6）。始めるときに、前半が入った main と突き合わせて、この変更の `design.md` に細目を書く。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `architecture`: 要件を足す（One screen part writes to the editor）。

## Impact

- `src/ui/` と `src/editor/`、単体テスト、`test/check-structure.mjs`、`docs/design-notes.md`、`AGENTS.md`。細目は `tasks.md`。
