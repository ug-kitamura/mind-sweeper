## 1. 仕様

- [x] 1.1 `messages` の仕様の差分（場所と消え方、フェード、重ねない、出す場面と出さない場面）
- [x] 1.2 `export` `file-import` `obsidian-integration` の差分

## 2. 実装

- [x] 2.1 `showMessage`: 同じ文の箱が出ていれば、重ねずに時間を数え直す
- [x] 2.2 `view.ts`: `new Notice` をやめ、知らせをすべて `showMessage` に流す
- [x] 2.3 `view.ts` の `importFiles`: コピーした・コピー中・取り込めなかったの知らせ
- [x] 2.4 `i18n.ts`: 文言（コピーしています、コピーしました、ほか n 個）、設定「アニメーション」の説明

## 3. テスト

- [x] 3.1 操作テスト: 通知を数える確かめを、右下のメッセージに。Obsidian の通知が 1 つも出ないこと
- [x] 3.2 操作テスト: コピーの知らせ（1 つ、複数、保管庫のファイルは出ない、時間がかかるとき、失敗）
- [x] 3.3 操作テスト: 同じ文は重ならない。失敗の知らせ（クリップボード、名前の変更）が右下に出る
- [x] 3.4 `npm run lint` `npm run build` `npm run test:unit` `npm run test:e2e`

## 4. 文書

- [x] 4.1 `README.md`（設定の表）、`docs/design-notes.md` `docs/verification.md`
- [x] 4.2 archive して `openspec/specs/` に反映する（`messages` の Purpose を書く）
