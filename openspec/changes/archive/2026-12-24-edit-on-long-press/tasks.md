## 1. 仕様

- [x] 1.1 `pointer-operations` に「長押しで編集に入る」を足す

## 2. 実装（`src/core/canvas.ts`）

- [x] 2.1 押している間のタイマー（0.5 秒）。ドラッグになったら・離したら止める
- [x] 2.2 編集に入り、記号の後ろから末尾まで（コード・引用・表は全体）を選ぶ
- [x] 2.3 ボタンを離したときに、範囲を選び直す

## 3. テスト

- [x] 3.1 操作テスト: 子のあるノード・子のいないノード・見出し・チェック・表の長押し、選ぶ範囲、離したあとも開閉しない
- [x] 3.2 操作テスト: 動かしたらドラッグ、短いクリックは今までどおり、ルート・丸・四角・プレゼン中は入らない
- [x] 3.3 `npm run lint` `npm run build` `npm run test:unit` `npm run test:e2e`

## 4. 文書

- [x] 4.1 `README.md`、`docs/design-notes.md` `docs/verification.md`
- [x] 4.2 archive して `openspec/specs/` に反映する
