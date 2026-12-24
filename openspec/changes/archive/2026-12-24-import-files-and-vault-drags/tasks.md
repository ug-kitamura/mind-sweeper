## 1. 仕様

- [x] 1.1 `file-import` の仕様の差分（外のファイル、名前、保管庫のファイル、足す場所、編集中、元に戻す）
- [x] 1.2 `media` から取り込みの 2 要件を外す差分、`pointer-operations` のファイルのドロップの差分、`documentation` の README に書く場面の言い方

## 2. 本体（`src/core/canvas.ts`）

- [x] 2.1 `CanvasHost.importMedia` を `importFiles` に、`draggedLinks` を足す
- [x] 2.2 ドロップと貼り付けの相手を全ファイルにし、フォルダを除く（`carriedFiles`）
- [x] 2.3 Obsidian の中のドラッグを受け取る（`dragover` で色、`drop` でノード、編集中はカーソルの位置）

## 3. 外側（`src/view.ts`）

- [x] 3.1 `importFiles`: 画像と動画は埋め込み、ほかはリンク。保管庫の中のファイルはコピーしない
- [x] 3.2 `draggedLinks`: `app.dragManager` から、運んでいる保管庫のファイルを読む

## 4. テスト

- [x] 4.1 操作テスト: ふつうのファイルのドロップと貼り付け（コピーとリンク）、混ぜたとき、フォルダ
- [x] 4.2 操作テスト: Obsidian の中のドラッグ（1 つ、複数、リンク、フォルダ、表の上、編集中、プレゼン中）
- [x] 4.3 操作テスト: 保管庫の中のふつうのファイルを PC から運んだとき、コピーしない
- [x] 4.4 `npm run lint` `npm run build` `npm run test:unit` `npm run test:e2e`

## 5. 文書

- [x] 5.1 `README.md`（画像と動画の節、知っておくこと、ファイルと通信の扱い）
- [x] 5.2 `docs/design-notes.md` `docs/verification.md` `docs/backlog.md`
- [x] 5.3 archive して `openspec/specs/` に反映する（`file-import` の Purpose を書く）
