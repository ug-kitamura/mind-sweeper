## 1. 読み方（domain）

- [x] 1.1 `domain/tree.ts`: 種類 `comment` を足し、ブロックの仲間に入れる
- [x] 1.2 `domain/markdown/line.ts` の `commentEnd`、`parse.ts`: コメントを 1 つのノードとして読む
- [x] 1.3 単体テスト: 1 行、複数行、`%%`、閉じていない、後ろに文字、字下げ、項目の下、開いて閉じて同じ、動かす・直す。ランダムテストにコメントの行を足す

## 2. 見た目（ui）

- [x] 2.1 `ui/parts/node-renderer.ts`: 文字をそのまま入れる。`node-media.ts` `inline-editor.ts`: コードと同じに、埋め込みと書式を扱わない
- [x] 2.2 `styles.css`: 薄い色、空白と改行はそのまま
- [x] 2.3 操作テスト: 文字が見える、色、複数行の入力欄で直せる、中の書式を描かない

## 3. 確かめと文書

- [x] 3.1 `npm run lint` `npm run build` `npm run check:structure` `npm run test:unit` `npm run test:e2e`、実ノートの完全一致
- [x] 3.2 `README.md`、`docs/design-notes.md`、`docs/backlog.md`
- [x] 3.3 本人の答え（記号は見せたまま。カーソルは中身の末尾、長押しは中身だけ）に合わせる: `commentInner`、`inline-editor.ts`、`pointer.ts`、単体テストと操作テスト
- [x] 3.6 文字がコメントだけの項目・見出しに、書式とアイコンを付けない: `editor/state.ts` の `markTargets`、入力欄の `formats`、単体テストと操作テスト
- [x] 3.7 文の途中のコメントを薄い色で見せる: `domain/comments.ts` の `markComments`、`node-renderer.ts`、`styles.css`、単体テストと操作テスト
- [x] 3.8 プレゼン中はコメントを見せない: ノードの印 `hidden`、`visibleKids`、`EditorState.markHidden`、検索、入った直後の合わせ直し、単体テストと操作テスト
- [x] 3.9 本人の指摘に合わせる: 文字がコメントだけでも、見せる子があれば、プレゼン中も残す（`hidesWhenPresenting`、単体テストと操作テスト、仕様）
- [x] 3.4 実物（Obsidian）で確かめ、`docs/verification.md` に書く
- [ ] 3.5 archive して `openspec/specs/` に反映する
