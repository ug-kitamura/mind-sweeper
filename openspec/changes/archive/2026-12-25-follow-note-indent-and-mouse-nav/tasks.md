## 1. 字下げ（domain と editor）

- [x] 1.1 `domain/tree.ts`: `IndentUnit` と、文書の `indent`（ノートの字下げ。無ければ `null`）と `defaultIndent`。`useTab` をやめる
- [x] 1.2 `domain/markdown/parse.ts`: 入れ子の行を数えて、ノートの字下げを決める。3 つ目の引数で `defaultIndent` を受け取る
- [x] 1.3 `domain/markdown/serialize.ts`: 親の字下げに単位を 1 つ足す。中身の桁に届くまで足す
- [x] 1.4 `domain/operations.ts` の `settle`、`domain/markdown/clipboard.ts`、`editor/state.ts`、`editor/history.ts`: 2 つの値を引き継ぐ
- [x] 1.5 単体テスト: 3 つの単位、字下げの無いノートと既定、番号つきの下、深い所、兄弟のいる所、多数決と同数、数えない行、元に戻す

## 2. 設定「既定の字下げ」

- [x] 2.1 `ui/ports.ts` の `MapOptions.defaultIndent`、`obsidian/stored-data.ts`（既定はタブ。知らない値はタブ）
- [x] 2.2 `ui/mind-map.ts`: 作るときと設定が変わったときに、editor へ渡す
- [x] 2.3 `obsidian/settings-tab.ts` と `ui/i18n.ts`: 選ぶ欄（タブ / 空白 4 つ / 空白 2 つ）と説明
- [x] 2.4 操作テスト: 設定を変えて子を足すと、その字下げで保存される。項目の無いデータはタブ

## 3. マウスの戻る・進む

- [x] 3.1 `ui/parts/pointer.ts`: ボタン 3 と 4 は、何もせずに通す。プレゼン中は止める
- [x] 3.2 操作テスト: 表示が動かない、ふつうの動きを止めていない、プレゼン中は止める

## 4. プレゼン中のヘッダー

- [x] 4.1 `styles.css`: 名前と道筋の文字 20px、ボタンの絵 28px、高さ 56px（値は 1 か所にまとめる）
- [x] 4.2 操作テスト: プレゼン中だけ大きく、終わると戻る

## 5. 記号の決まり

- [x] 5.1 単体テスト: `*` の並び、親から借りる、相手がいなければ `-`、`)` の番号

## 6. 確かめと文書

- [x] 6.1 `npm run lint` `npm run build` `npm run check:structure` `npm run test:unit` `npm run test:e2e`、実ノートの完全一致
- [x] 6.2 `README.md`（設定の表、ファイルの書かれ方、プレゼンモード、マウス）、`docs/design-notes.md`、`docs/backlog.md`（入れた 4 件を消す）
- [x] 6.3 実物（Obsidian）で確かめ、`docs/verification.md` に書く（マウスの戻る・進むは、本人のマウスで。本人が OK、2026-12-25 15:23）
- [x] 6.4 archive して `openspec/specs/` に反映する
