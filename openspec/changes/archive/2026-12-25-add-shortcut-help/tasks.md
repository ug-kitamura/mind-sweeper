## 1. 表と部品（ui）

- [x] 1.1 `ui/help.ts`: 表の中身（`HELP_SECTIONS`）と、表を出す部品（`HelpDialog`）
- [x] 1.2 `ui/i18n.ts`: 日本語と英語の文言。`editor/input-rules.ts`: `openHelp`
- [x] 1.3 `ui/mind-map.ts`: `toggleHelp`、キーの入り口、読み込み・プレゼン・終了で閉じる
- [x] 1.4 `styles.css`: 中央の表、ごく薄い幕、2 列

## 2. ボタン（obsidian）

- [x] 2.1 `obsidian/view.ts`: ヘッダーの右端にヘルプのボタン。絵の名前は、ある物を探す。プレゼン中は残さない

## 3. 確かめと文書

- [x] 3.1 単体テスト: 表のキーがキーの表にある、説明が 2 つの言語にある
- [x] 3.2 操作テスト: ボタンの並び、中央に出る、幕の色、閉じ方 4 通り、開いている間のキー、編集中、読み込み、プレゼン
- [x] 3.3 `npm run lint` `npm run build` `npm run check:structure` `npm run test:unit` `npm run test:e2e`、実ノートの完全一致
- [x] 3.4 `README.md`、`docs/design-notes.md`
- [x] 3.5 実物（Obsidian）で確かめ、`docs/verification.md` に書く（ボタンの絵と場所、表の色、`F2` などのキー）
- [x] 3.6 archive して `openspec/specs/` に反映する
