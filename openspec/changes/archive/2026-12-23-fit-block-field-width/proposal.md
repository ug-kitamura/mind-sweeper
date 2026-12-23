## Why

本人の指摘（2026-12-23 夜、6 点目）。表・引用・コードブロックのノードを編集すると、入力欄の横幅が、中身よりずっと大きく取られる。書いた文字が見える分の幅で十分。

今は、編集中のノードの幅を、決まった値（1 行の長さの上限と 40em の小さいほう）にしている。

## What Changes

- コード・引用・表の入力欄の幅を、いちばん長い行に合わせる。打つたびに合わせ直す
- 上限は、今までと同じ（1 行の長さの上限と 40em の小さいほう）。超える行は、今までどおり折り返す
- 下限は 8em（空に近いときに、欄がつぶれないように）

## Capabilities

### New Capabilities

（なし）

### Modified Capabilities

- `map-appearance`: コード・引用・表の入力欄の幅

## Impact

- `src/core/canvas.ts`（`startBlockEdit`）、`styles.css`、操作テスト、`AGENTS.md`
