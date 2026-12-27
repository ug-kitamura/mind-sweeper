## 1. 絵を変える（obsidian）

- [x] 1.1 `obsidian/view.ts`: ヘルプの絵の名前（`HELP_ICON`）と中身（`helpIconSvg`）。`helpIcon` を外す
- [x] 1.2 `obsidian/plugin.ts`: 読み込みで絵を登録し、無効にするときに外す

## 2. テスト

- [x] 2.1 `test/obsidian-mock.ts`: `addIcon`、`removeIcon` の代用品（登録した絵を覚える）
- [x] 2.2 操作テスト: ヘッダーの並びの最後がヘルプの絵（`mind-sweeper-help-icon`）。登録した絵は丸なしの「？」の形で、丸を含まない
- [x] 2.3 `test/obsidian-mock.ts`: 登録した絵を Obsidian と同じ形（100×100 の `<svg>`、クラスは `svg-icon` と id）でボタンに描く。操作テスト: 絵がボタンの中に収まり、`styles.css` の決まりに捕まらない

## 3. 文書と確かめ

- [x] 3.1 `docs/design-notes.md`、`docs/verification.md`
- [x] 3.2 Lint、ビルド、構成、単体、操作のテスト
- [x] 3.3 作者の確かめ（実物の Obsidian）のあと、archive
