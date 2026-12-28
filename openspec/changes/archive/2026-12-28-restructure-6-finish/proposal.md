# Proposal

## Why

組み替え `restructure-input-and-devices`（スマホと iPad の対応で散らばった「端末の違い」と「入力手段の違い」を表にまとめる。6 段）の、段 6。全体の動機、作者の決定、設計は、その変更の `proposal.md` と `design.md` にある（archive 済み。`openspec/changes/archive/2026-12-27-restructure-input-and-devices/`）。作者の決定（2026-12-28）で、段ごとに 1 つの変更にして、段の PR をマージするときに仕様を同期して archive する。

## What Changes

- 見た目の変わらない `styles.css` の整理、500 行に近いファイルの見直し、文書、見つけた事の一覧。
- 動きは変えない。DOM、今あるクラス名、文言、Obsidian のコマンドの id はそのまま。
- 設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md` の Decisions 5（端末のクラス）、14、16。段 5 までが入ったコードと突き合わせた細目は、この変更の `design.md`。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `architecture`: 足す要件は 1 つ（組み替えの前後を比べる道具と、控える物）。

## Impact

- `test/e2e-snapshot.cjs`（計算済みのスタイル）、`styles.css`、`src/editor/state.ts`（分けるなら）、`docs/design-notes.md`、`docs/backlog.md`、`AGENTS.md`、仕様 `architecture`。細目は `tasks.md`。
