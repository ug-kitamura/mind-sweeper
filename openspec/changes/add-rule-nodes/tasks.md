## 1. 読み方と決まり（domain）

- [x] 1.1 `tree.ts`: 種類 `rule`、`isBlock` に入れる、`isMultiline` を足す
- [x] 1.2 `markdown/line.ts` `markdown/parse.ts`: 線として読む（下線式の見出しは除く）、置き場所を決める `placeRules`
- [x] 1.3 `kinds.ts`: 線は見出しの並びに置ける。最後の見出しのすぐ後ろが線なら、その後ろの中身を見出しにしない。足した見出しのレベルは、線を飛ばして前の見出しに合わせる
- [x] 1.4 `operations.ts`: `applyLine` で線を書ける・直せる、線が無くなったあとの後始末 `absorbTail`、読み直しで親が変わったノードの id `adoptMoved`
- [x] 1.5 単体テスト: 置き場所（見出しの前、最後の線、文と文の間、続けて並んだ線、下線式の見出し、項目の中、フロントマター）、書く・動かす・消す・書き直す・貼る、ランダムな編集

## 2. 見た目と編集（ui）

- [x] 2.1 `isMultiline` に替える 7 か所（入力欄の種類、長い物、埋め込み、打ち始め、読み直しの続き）
- [x] 2.2 `node-renderer.ts` `stage.ts` `styles.css`: アクセント色のやや太い線、枝のつなぎ
- [x] 2.3 操作テスト: 見た目と並び、F2、書式が付かない、子を足せない、Enter、`***` と書く、項目へ落とす、消す、プレゼン

## 3. 確かめと文書

- [x] 3.1 `npm run lint` `npm run build` `npm run check:structure` `npm run test:unit` `npm run test:e2e`、実ノートの完全一致
- [x] 3.2 `README.md`、`docs/design-notes.md`、`docs/backlog.md`、`docs/verification.md`
- [x] 3.3 実物（Obsidian）で、本人の例のノート（`AIナレッジベース構築.md`）を開いて確かめ、`docs/verification.md` に書く
- [ ] 3.4 archive して `openspec/specs/` に反映する（下の 6 のあとで）

## 4. 実物を触ったあとの直し（2026-12-25）

- [x] 4.1 見た目: 枝と同じ色・太さの点線にし、親からの枝も点線にする（`edges.ts` `styles.css`）
- [x] 4.2 長さ: 同じ親の下の、いちばん幅の広いノードに合わせる（`layout-runner.ts`）
- [x] 4.3 置き場所: いちばん最後の線と、最後の「線 + 締めの文」は、いちばん上の並びのいちばん下に置く（`parse.ts`）
- [x] 4.4 単体テストと操作テストを合わせる
- [x] 4.5 `README.md`、`docs/design-notes.md`
- [x] 4.7 長さを 96px〜480px に収める（`layout-runner.ts`、操作テスト）
- [x] 4.6 実物（Obsidian）で、点線の見え方と、長さを確かめる

## 5. つられて動く不具合の直し（2026-12-25）

- [x] 5.1 置き場所の決まりを、線のすぐ後ろだけで決め、線そのものだけを動かす形にする（`parse.ts` の `placeRules`。後ろの中身を上げる決まりと `absorbTail` をやめる。`normalizeKinds` の、線の後ろの中身の例外をやめる）
- [x] 5.2 バレットにすると区切り線として読まれる文字のノードは、区切り線にする（`kinds.ts` の `setKind`）
- [x] 5.3 ランダムな操作のテストに「操作していないノードの親は変わらない」「線の行き先は 2 つだけ」を足す。本人の見つけた形を、単体テストと操作テストに足す
- [x] 5.4 `README.md`、`docs/design-notes.md`
- [x] 5.5 実物（Obsidian）で、本人の見つけた形を確かめる

## 6. 置き場所の決まりを全部外す（2026-12-25 14:46）

- [x] 6.1 `parse.ts`: 線を別の並びへ移す `placeRules` を消す（線は、ふつうの文と同じ場所に読む）
- [x] 6.2 `kinds.ts`: 動かした見出しが、線より前に入ったときも、見出しの種類を隣に合わせて変える
- [x] 6.3 `placement.ts` `editor/state.ts` `ui/notices.ts`: 線の知らせを「すぐ前の見出しの中に置きました」の 1 つにする。入った先がたたんであれば開く
- [x] 6.4 単体テストと操作テストを合わせる。ランダムな操作の見張りを、区切り線も含めた「操作していないノードは 1 つも動かない」に強める
- [x] 6.5 `README.md`、`docs/design-notes.md`。変更の名前を `add-rule-nodes` に替える（前の名前 `place-rules-between-headings` は、やめた読み方の名前）
- [x] 6.6 実物（Obsidian）で確かめる（本人が試して OK、2026-12-25 15:16）
