## Why

本人の指摘（2026-12-24）: 「AGENTS.md で仕様が事細かに書かれているが、これは本来 openspec の仕様でカバーされるべきであり、AGENTS.md の中身はごく小さく保っておくべき。README にも仕様について詳しく書かれているが、これも openspec の仕様でカバーされればよく、ユーザにとっての説明書と言えない。Obsidian を使い始めた人で、マインドマップで情報を整理したいと考えている人にわかりやすい内容にしたい」。

今の `AGENTS.md` は 160 行・約 46 KB で、「決定済みの仕様」「検証の状況」「改善の候補」が 1 つのファイルに積み重なっている。中身の大半は `openspec/specs/` と重なり、残りは作りの理由と経緯。`README.md` は 211 行で、種類の自動変換の場合分けのような細かい決まりが先頭にあり、はじめての人が「入れて、開いて、動かす」までにたどり着きにくい。

## What Changes

- `AGENTS.md` を、入り口（案内、進め方の決まり、コマンド、構成のあらまし）だけにする（約 60 行）。
- `AGENTS.md` と `README.md` にしか無かった動きの決まりを、`openspec/specs/` に移す（設定の一覧、下線式の見出しとコメントの読み方、飛び階層、範囲の書式と行頭の記号、取り込みの「元に戻す」、エクスポートの余白・上限・絵にできない物）。
- 作りの理由・試してやめたこと・ソースの構成を `docs/design-notes.md` に、実物での確かめの記録を `docs/verification.md` に、候補を `docs/backlog.md` に移す。
- `README.md` を、Obsidian を使い始めた人のための説明書に書き直す（画面の絵、入れ方、最初の一歩、目的ごとのできること、キーの早見表、設定、知っておくこと、ファイルと通信の扱い）。
- 文書の分け方そのものを、新しい仕様 `documentation` として残す（次に書き足す人と AI が、同じ形を保てるように）。

## Impact

- `AGENTS.md`、`README.md`
- 新規: `docs/design-notes.md`、`docs/verification.md`、`docs/backlog.md`、`assets/screenshot.png`
- 仕様: 新規 `documentation`。`markdown-node-mapping`、`obsidian-integration`、`media`、`export` に、今の動きを書き足す
- コードと動きは変わらない（仕様に足すのは、今すでにそう動いている決まりだけ）
- 言葉は日本語のまま（英語化は、コミュニティへの登録の直前。本人、2026-12-24）
