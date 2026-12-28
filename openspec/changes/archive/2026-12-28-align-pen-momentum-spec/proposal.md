# Proposal

## Why

仕様と実物が食い違っている（issue 67）。仕様 `pointer-operations` の「Momentum after a fast swipe」は「ペンに慣性なし」と書くが、実物（0.2.0）では、スマホとタブレットのペン（Apple Pencil）は指と同じ決まりに従うので、速く払うと視点が先まで動く。コードでは、指とペンが `POINTERS`（`src/ui/rules/pointer.ts`）の同じ項目 `momentum` を使う。組み替え `restructure-4-pointer` で見つけ、`docs/backlog.md` に書いてあった。

作者の決定（2026-12-28）: 動きは変えず、仕様を実物に合わせる。スマホとタブレットのペンは、ほかの決まり（編集しない、ノードからのドラッグは視点の移動、長押しで持ち上げる）もすべて指と同じで、作者が実機の iPad で Apple Pencil を試して問題がなかった。

## What Changes

- 仕様: Obsidian のモバイルアプリでは、ペンも指と同じく、速く払って離すと慣性がある。慣性がないのは、マウス（どの端末でも）と、PC の指とペン。
- プラグインのコードは変えない。ピンチの慣性も変えない（ペンはピンチに加わらない）。
- 操作のテストに、タブレットのペンの速い払いを足す（仕様に足すシナリオの裏付け）。

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `pointer-operations`: 要件「Momentum after a fast swipe」を直す（ペンの扱い、シナリオを 1 つ足す）。

## Impact

- `openspec/specs/pointer-operations/spec.md`、`test/e2e/touch-motion.cjs`、`docs/design-notes.md`（慣性の段落）、`docs/backlog.md`（この件の項目を消す）、`docs/verification.md`（実機でしか分からない点）。`src/` は変えない。
