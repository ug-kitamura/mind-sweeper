## Why

キーで操作する道具なので、キーを思い出せないと使いにくい。今は README の「キーの早見表」を開くしかない。

本人の言葉（2026-12-25）:

- 「ペイン２の右上にヘルプボタン circle-question-mark があると良いと思います。場所はMarkdown として開くボタンと3点メニューボタンの間。クリックするとショートカットキーの表のモーダルが現れる。表はキー（Ctrl+→など）のラベルが左で、その説明が右側。モーダルはそれほど大きく無くて良い。画面中央か右上に出す。…アイコンメニューが開いているときにどうするかが難しいので、画面中央で良いかも。背景はごく薄いグレーで良い。（画像モーダルの時と同様）」
- 「ただし、プレゼンモードでヘルプボタンは非表示で良いです。」

## What Changes

- マップのヘッダーの右端（「Markdown として開く」の右、Obsidian の 3 点メニューの左）に、ヘルプのボタン（丸の中の「?」）を足す
- ボタンを押すと、ショートカットキーの表を、ウィンドウの中央に出す。左がキー、右が説明。背景は、画像と動画のモーダルと同じ、ごく薄い幕
- 表は、`Esc`、表の外側のクリック、× のボタン、ヘルプのボタンをもう一度押す、のどれでも閉じる。開いている間、マップのキーは働かない
- プレゼン中は、ヘルプのボタンを出さない（今の仕様 `presentation` の「ほかのボタンは出さない」のとおり。表も出さない）

## Capabilities

### New Capabilities

なし

### Modified Capabilities

- `obsidian-integration`: ヘッダーのヘルプのボタンと、ショートカットキーの表

## Impact

- `src/ui/help.ts`（新しいファイル。表の中身と、表を出す部品）、`src/ui/mind-map.ts`（`toggleHelp`）、`src/ui/i18n.ts`（日本語と英語の文言）、`src/editor/input-rules.ts`（`openHelp`）、`src/obsidian/view.ts`（ボタン）、`styles.css`
- テスト: `test/keymap.test.ts`（表のキーが、キーの表にあること）、`test/e2e.cjs`、`test/obsidian-mock.ts`（`getIcon`）
- 文書: `README.md`、`docs/design-notes.md`
- ファイルの形式、保存、ほかのキーの動きは変えない
