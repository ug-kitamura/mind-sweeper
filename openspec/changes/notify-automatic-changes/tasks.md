## 1. 数える（domain、editor）

- [x] 1.1 `domain/kinds.ts`: `kindChanges`（前後の木を id で比べて、変わり方ごとに数える）。`domain/placement.ts`: `parentIds`、`displaced`
- [x] 1.2 `editor/state.ts`: `EditorChange` に `converted` と `rulesMoved`。`commit` で数える。`editor/editor.ts`: 入力の確定は、書き直したノードを伝える
- [x] 1.3 単体テスト: 見出し → バレット、まとめて動かした数、変わらない移動、元に戻す、書き直したノード、区切り線の置き直し

## 2. 知らせる（ui）

- [x] 2.1 `ui/notices.ts`: 知らせの文。`ui/i18n.ts`: 日本語と英語の文言。`ui/mind-map.ts`: 知らせを受けて右下に出す
- [x] 2.2 操作テスト: 文を項目へ落とす、見出しを項目へ落とす、種類が変わらない移動、元に戻す、区切り線の置き直し

## 3. 確かめと文書

- [x] 3.1 `npm run lint` `npm run build` `npm run check:structure` `npm run test:unit` `npm run test:e2e`
- [x] 3.2 `README.md`、`docs/design-notes.md`
- [x] 3.5 区切り線の知らせを、出た場所ごとの文に分ける（実物で気づいた）
- [x] 3.7 区切り線の置き場所の決まりを外した（変更 `add-rule-nodes`）のに合わせて、線の知らせを「すぐ前の見出しの中に置きました」の 1 つにする。土台の決まりから、区切り線の例外を外す
- [x] 3.6 比べる相手を全部のノードに広げ、区切り線の決まりのほかで場所が変わったノードの数も知らせる（`domain/placement.ts`）。仕様 `markdown-node-mapping` に「操作していないノードは動かさない」を足す
- [x] 3.3 実物（Obsidian）で確かめ、`docs/verification.md` に書く
- [ ] 3.4 archive して `openspec/specs/` に反映する
