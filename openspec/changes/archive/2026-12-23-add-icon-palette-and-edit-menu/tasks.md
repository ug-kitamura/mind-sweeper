## 1. 文字の決まり（core）

- [x] 1.1 `icons.ts`: 18 個の絵文字と線画の対応、道具の線画
- [x] 1.2 `markdown.ts`: `splitIcon` `toggleIcon`、`toggleMark` `hasMark` が行頭のアイコンをよける
- [x] 1.3 `markdown.ts`: `toggleMarkRange`
- [x] 1.4 単体テスト

## 2. パネル

- [x] 2.1 `palette.ts`: パネルの DOM、開閉、状態の反映
- [x] 2.2 `canvas.ts`: パネルの組み込み、アイコンの付け外し、マップの操作と分ける
- [x] 2.3 ノードの行頭のアイコンを線画で描く
- [x] 2.4 開閉の保存（`paletteOpen`）

## 3. 編集中の書式とメニュー

- [x] 3.1 入力欄の範囲の読み書き（1 行と複数行の共通化）
- [x] 3.2 編集中の右クリックのメニュー（`CanvasHost.showEditMenu`、フォーカスの保持）
- [x] 3.3 `Ctrl+B` `Ctrl+I`
- [x] 3.4 パネルの書式のボタン（編集中は範囲）

## 4. テストと文書

- [x] 4.1 操作テスト
- [x] 4.2 `README.md` `AGENTS.md`
- [x] 4.3 ビルド、単体テスト、操作テスト、実際のノートの読み書きの一致
