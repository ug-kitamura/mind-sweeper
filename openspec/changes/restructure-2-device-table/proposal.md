# Proposal

## Why

組み替え `restructure-input-and-devices`（スマホと iPad の対応で散らばった「端末の違い」と「入力手段の違い」を表にまとめる。6 段）の、段 2。全体の動機、作者の決定、設計は、その変更の `proposal.md` と `design.md` にある（archive 済み。`openspec/changes/archive/2026-12-27-restructure-input-and-devices/`）。作者の決定（2026-12-28）で、段ごとに 1 つの変更にして、段の PR をマージするときに仕様を同期して archive する。

## What Changes

- PC・タブレット・スマホで違う事（今は 18 項目。`ui` で端末の種類を比べている 17 か所と、`obsidian` で `Platform` を読んでいる 15 行）を 1 つの表（`src/ui/rules/device.ts`）にまとめ、ほかの場所では端末の種類を比べない。Obsidian の `Platform` を読むのは `src/obsidian/device.ts` だけにする。
- 動きは変えない。DOM、今あるクラス名、文言、Obsidian のコマンドの id はそのまま。
- 設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 5、10、12（4 と 5）。段 1 が入った main と突き合わせた細目（項目の名前と値、読む所、構成の確かめ、単体テスト）は、この変更の `design.md`。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `architecture`: 要件を足す（One device table）。

## Impact

- `src/ui/` と `src/obsidian/`、単体テスト、`test/check-structure.mjs`、`docs/design-notes.md`、`AGENTS.md`。細目は `tasks.md`。
