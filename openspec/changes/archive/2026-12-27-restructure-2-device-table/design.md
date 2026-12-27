# Design

全体の設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md`（Decisions 5、10、12）。ここには、段 1 が入った main（2026-12-28）と突き合わせて決めた、段 2 の細目だけを書く。

## 今の場所（数え直し）

- `ui` で端末の種類を比べている所: 17 か所、12 ファイル（`fingers.ts` 2、`mind-map.ts` 1、`stage.ts` 1、`rules/help.ts` 3、`widgets/help-dialog.ts` 1、`parts/layout-runner.ts` 1、`parts/file-drop.ts` 1、`parts/tool-panel.ts` 2、`parts/inline-editor.ts` 1、`parts/history-buttons.ts` 1、`parts/edit-buttons.ts` 1、`parts/viewport.ts` 2）。
- `obsidian` で `Platform` を読んでいる所: 15 行、3 ファイル（`view.ts` 10、`menus.ts` 1、`desktop.ts` 4）。

## Decisions

### 1. 表の形

`src/ui/rules/device.ts` に、型 `Device`、型 `DeviceProfile`、表 `DEVICES: Record<Device, DeviceProfile>` を置く。項目の名前と今の値:

| 項目 | 型 | PC | タブレット | スマホ | 読む所 |
| --- | --- | --- | --- | --- | --- |
| `touch` | boolean | false | true | true | `fingers.ts`（2 か所）、ヘルプのモーダルの `is-touch` |
| `stopsSystemDrag` | boolean | false | true | true | `mind-map.ts` の `dragstart` |
| `acceptsDrops` | boolean | true | false | false | `parts/file-drop.ts` |
| `mapButtons` | boolean | false | true | true | `parts/history-buttons.ts` `parts/edit-buttons.ts`（段 3 で、コマンドの並びに替える） |
| `panel` | `"remembered"` / `"whileUsed"` | remembered | remembered | whileUsed | `parts/tool-panel.ts`（2 か所） |
| `screenKeyboard` | boolean | false | true | true | `parts/layout-runner.ts` `parts/viewport.ts` |
| `enterInMultiline` | `"commit"` / `"newline"` | commit | newline | newline | `parts/inline-editor.ts` |
| `firstFitMin` | number | 0.5 | 0.5 | 1 | `parts/viewport.ts` |
| `header` | `"full"` / `"short"` | full | full | short | `obsidian/view.ts`（段 3 で、コマンドの並びに替える） |
| `headerZoom` | boolean | true | true | false | `obsidian/view.ts` |
| `paneMenu` | `"short"` / `"full"` | short | short | full | `obsidian/view.ts`（段 3 で、コマンドの並びに替える） |
| `offersExport` | boolean | true | false | false | `obsidian/menus.ts` |
| `keepsSwipesOff` | boolean | false | true | true | `obsidian/view.ts`（マップ、プレゼンの画面に渡す値）、ヘルプのモーダル |
| `avoidsBottomBar` | boolean | false | true | true | `obsidian/view.ts`（2 か所） |
| `help` | `readonly ("gestures" / "keys")[]` | keys | gestures, keys | gestures | `rules/help.ts` |
| `helpName` | `StringKey` | `helpTitle` | `helpControls` | `helpControls` | ヘルプのモーダル、`obsidian/view.ts`（2 か所） |
| `rootClasses` | `readonly string[]` | なし | `mind-sweeper-touch` | `mind-sweeper-touch` | `stage.ts` |
| `paneClasses` | `readonly string[]` | なし | `mind-sweeper-mobile` | `mind-sweeper-phone` `mind-sweeper-mobile` | `obsidian/view.ts` |

- 全体の設計の表の「プレゼン中にヘッダーを大きくする」は、コードではなく CSS だけが読む（`mind-sweeper-mobile` が無いペインだけ大きくする）。読む所の無い真偽の項目は作らず、`paneClasses` の項目のコメントに書く。CSS だけが読む違いは、クラスの項目が持つ。
- クラスを付けるのは、`rules/device.ts` の表の値をそのまま付ける 2 か所（`Stage` がマップの根に、`view.ts` がペインに）。今の `classList.toggle(名前, false)` は何も付けないのと同じなので、DOM は変わらない。
- 項目には、今のコメント（なぜその端末でそうするか）を移す。読む所のコメントは、動きの説明だけにして、「スマホとタブレットでは」の言い方を減らす。

### 2. `Stage` と部品

- `Stage` は、`device` の代わりに `profile: DeviceProfile` を持つ。`MindMap` が、ホストの `device`（`MapHost.device`、種類の名前のまま）から `DEVICES[host.device]` を引いて渡す。ホストが渡すのは種類の名前だけで、表を引くのは `ui` の中。
- 部品は `this.stage.profile.screenKeyboard` のように読む。`ui` の中で `Device` の文字（`"desktop"` `"tablet"` `"phone"`）が出るのは `rules/device.ts` だけになる。
- `rules/help.ts`: `helpSections(device)` は `helpSections(kinds: DeviceProfile["help"])`（並びの順に表をつなぐ）にする。`helpName(device)` は消して、表の `helpName` を読む。
- `widgets/help-dialog.ts`: ホストから `device` の代わりに `profile` を受け取る。`is-touch` は `touch`、スワイプを通さない印は `keepsSwipesOff` を読む（今は 1 つの比べで両方を決めている。値はどの端末でも同じなので、DOM は変わらない）。

### 3. `obsidian` の層

- `src/obsidian/device.ts` を作る。`Platform` を読むのはここだけ。出す物: `currentDevice(): Device`、`isMac(): boolean`、`hasElectron(): boolean`（今の `Platform.isDesktopApp`）。値は呼ぶたびに読む（今と同じ時に読むため。`view.ts` は、開くたびに読んでいる）。
- `view.ts`: `Platform.isPhone` と `Platform.isMobile` の比べを、`DEVICES[currentDevice()]` の項目に替える。ヘッダーのボタンとペインのメニューは、並びを作る形はそのままで、`phone` という名前の代わりに `header === "short"`、`headerZoom`、`paneMenu === "full"` を読む（並びを表にするのは段 3）。プレゼンの画面（`PresentationScreen`）に渡す値は `keepsSwipesOff`。
- `menus.ts`: `offersExport`。`menus.ts` は表を引かず、呼ぶ側から `MenuContext` で受け取るか、`currentDevice()` から引く。呼ぶ所が 1 つなら、引数が増えない後者。
- `desktop.ts`: `hasElectron()`。

### 4. 構成の確かめ（`test/check-structure.mjs`）に足す決まり

- 端末の種類の文字（文字列 `"desktop"` `"tablet"` `"phone"` そのもの）が `src/` に出てよいのは、`src/ui/rules/device.ts` と `src/obsidian/device.ts` だけ。
- `obsidian` の `Platform` を読める（import できる）のは `src/obsidian/device.ts` だけ。
- 段 1 のレビューの残り: `widgets/` は `editor` の層を読まない。
- それぞれ、わざと破ると失敗することを確かめる（確かめたあと、破った所は戻す）。

### 5. 単体テスト（`test/device.test.ts`）

- 3 つの端末すべての、すべての項目の今の値を、上の表のとおりに書いて比べる（表を書き換えたら、テストも書き換えないと通らない。意図しない変更を止める）。
- `helpSections` が、PC・タブレット・スマホで、今と同じ並びを返す。
- 画面なしの型検査（`tsconfig.core.json`）に通る。`test:unit` に入る（`test/run-unit.mjs` が `test/*.test.ts` を全部流すので、`package.json` は変えない）。

### 6. 文書

- `docs/design-notes.md`: 端末ごとの違いは表を見る。違いを足すときは、表に項目を足して、読む所でその項目を読む。
- `AGENTS.md`: 「端末の違いを足すときは `src/ui/rules/device.ts` に項目を足す。ほかの場所で端末の種類を比べない」を 1 行で。
- `docs/backlog.md`: `mind-sweeper-touch` と `mind-sweeper-mobile` は今、同じ端末（タブレットとスマホ）に付く。0.2.0 で初めて公開される名前なので、まとめるかどうかは公開の前に決める（段 6 で作者に聞く）。

## Risks

- 1 つの比べを 2 つの項目に分ける所（ヘルプのモーダル）と、名前を替える所（`phone` を `header` `headerZoom` `paneMenu` に）で、値を取り違えると動きが変わる。単体テストの表と、前後の画面の比べ（185 件）で見る。
- ペインのメニューの項目の絵と節は、前後の画面の比べでは見えない所がある（段 3 で単体テストを足す）。段 2 は、メニューを作るコードの並びを動かさない。
