## 1. ボタンを足す（obsidian）

- [x] 1.1 `obsidian/note-buttons.ts`: ノートのペインにボタンを足す、閉じたペインの覚えを捨てる、全部外す、名前を付け直す
- [x] 1.2 `obsidian/plugin.ts`: レイアウトの準備、`layout-change`、`active-leaf-change` でつなぐ。無効にするときに外す。言語を変えたら名前を付け直す

## 2. テスト

- [x] 2.1 `test/obsidian-mock.ts`、`test/harness.ts`: ノートのペインの代用品、ワークスペースの出来事
- [x] 2.2 操作テスト: ノートのボタンを押すと、そのペインがマップになる。ファイルは変わらない
- [x] 2.3 操作テスト: あとから開いたノートにも出る。同じノートに 2 つは出ない。無効にすると消える
- [x] 2.4 操作テスト: 言語を変えると、ボタンの名前がすぐ変わる

## 3. 文書と確かめ

- [x] 3.1 `README.md`、`README.ja.md`、`docs/design-notes.md`、`docs/verification.md`
- [x] 3.2 Lint、ビルド、構成、単体、操作のテスト
- [ ] 3.3 作者の確かめ（PC とスマホ）のあと、archive
