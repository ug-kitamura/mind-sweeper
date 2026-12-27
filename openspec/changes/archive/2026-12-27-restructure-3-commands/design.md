# Design

全体の設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md`（Decisions 3、4、10、11）。ここには、段 2 が入った main（2026-12-28）と突き合わせて決めた、段 3 の前半の細目だけを書く。`editor` に書ける場所を絞る事（Decisions 6）は、後半（`restructure-3b-editor-access`）。

## 今の場所（数え直し）

- 操作の名前: キーの表の `Command` 34 個（`rules/keymap.ts`）。実行はキーの部品の `switch`（`parts/keyboard.ts` の `run`、34 個の `case`）。
- 文言・絵・「出すか」「使えるか」を自分で持っている入口: `obsidian/menus.ts`（ノードのメニュー 13 項目、マップのメニュー 8 項目、元に戻す・やり直すの 2 項目）、`obsidian/view.ts`（ヘッダー 7 つ、ペインのメニュー 6 項目）、`obsidian/plugin.ts`（Obsidian のコマンド）、`parts/history-buttons.ts` と `parts/edit-buttons.ts`（マップの上のボタン 3 つ）。
- まとめ役 `MindMap` の、メニューのための取り次ぎ: `addChild` `addSibling` `edit` `deleteSelection` `toggleFormat` `copyText` `cutText` `pasteText` `toggleFold` `canUndo` `canRedo` `undo` `redo` `selection`。
- 操作のテストが呼ぶ名前（残す）: `canvas.focus` `toggleHelp` `openSearch` `fit` `showMessage` `expandAll` `collapseAll` `selected` `destroy` と、`canvas.parts.…`（`test/` を検索して、呼ばれている名前はすべて残す）。

## Decisions

### 1. コマンドの表（`src/ui/rules/commands.ts`）

- 名前 `CommandName` は、今の `Command` の 34 個に、次を足す: `copy` `cut` `paste` `highlight` `expandAll` `collapseAll` `fit` `present` `openAsMarkdown` `help` `openRightSidebar` `exportPng` `exportPdf`。`rules/keymap.ts` の `Command` は、この型を読む（キーの表の行に、表に無い名前を書くと型検査で落ちる）。
- 1 つの操作に書く事（型 `CommandSpec`）: 文言（`StringKey`、または状況から決める関数）、絵（Obsidian のアイコンの名前、または状況から決める関数）、マップの上のボタンの線画（`TOOL_SVG` の鍵。あれば）、ノートを変えるか、出すか（`offered`）、使えるか（`enabled`）、実行するのはマップかホストか。キーだけの操作（矢印、`block` など）は、文言と絵を持たない。
- 状況（型 `Situation`）: 対象のノード、複数選択か、プレゼン中か、元に戻せるか、やり直せるか、入力中か、端末の行。画面を使わない値だけ。
- 今の決まりを、そのまま写す（`menus.ts` の `if` から）:

| 操作 | 文言 | 絵 | 出すか | 使えるか |
| --- | --- | --- | --- | --- |
| `addChild` | `addChild` | `plus` | 1 つ選択で、コード・引用・表でない | いつも |
| `addSibling` | `addSibling` | `list-plus` | 1 つ選択で、根でない | いつも |
| `edit` | `edit` | `pencil` | 1 つ選択 | いつも（マップの上のボタンは、プレゼン中に薄くする） |
| `toggleFold` | 畳んでいれば `unfold`、いなければ `fold` | `chevrons-up-down` / `chevrons-down-up` | 1 つ選択で、子がある | いつも |
| `cut` | `cut` | `scissors` | 根でない | いつも |
| `copy` | `copy` | `copy` | いつも | いつも |
| `paste` | `paste` | `clipboard-paste` | 1 つ選択で、コード・引用・表でない | いつも |
| `bold` `italic` `highlight` | 同じ名前 | `bold` `italic` `highlighter` | 複数選択、または、根でなくコード・引用・表でない | いつも |
| `exportPng` `exportPdf` | 根なら `exportAllPng` `exportAllPdf`、ほかは `exportBranchPng` `exportBranchPdf` | `image-down` `file-down` | 1 つ選択で、端末の表の `offersExport` | いつも |
| `delete` | `remove` | `trash-2` | 根でない | いつも |
| `undo` `redo` | 同じ名前 | `undo-2` `redo-2` | いつも | 元に戻せる / やり直せる |
| `openSearch` | `search` | `search` | いつも | いつも |
| `present` | `presentStart` | `play` | いつも | いつも |
| `expandAll` `collapseAll` | 同じ名前 | `chevrons-up-down` `chevrons-down-up` | いつも | いつも |
| `fit` | `fit` | `maximize` | いつも | いつも |
| `openAsMarkdown` | `openAsMarkdown` | `file-text` | いつも | いつも |
| `help` | 端末の表の `helpName` | ヘルプの絵（`view.ts` の `HELP_ICON` の名前） | いつも | いつも |
| `openRightSidebar` | `openRightSidebar` | `sidebar-right` | いつも | いつも |

- この表と今のコードが食い違ったら、今のコードが正しい（動きを保って、食い違いを報告する）。
- 引数のある操作（パネルのアイコン、種類の切り替え）は、この段では今の道のまま（パネルの部品がコマンド係の関数を呼ぶ）。全体の設計は「同じ `run` を通す」としているが、名前に引数を持たせる形を決めるのは、`editor` への書き込みを絞る後半で一緒に行う。

### 2. 実行の入口（コマンド係 `parts/commands.ts`）

- `run(name, target?)`: 実行して、扱ったかどうかを返す（`escape` は、消す物も閉じる物も無ければ `false`。今のキーの部品の `run` と同じ）。キーの部品の `switch` を、ここへそのまま移す。キーの部品に残る物: どの表を引くか、`imeStart` と `type` と `menu` の扱い、`KEEP_PICKED` と、そのあとの複数選択の片付け（順番も今のまま。片付けを `run` の中へ入れるのは後半）。
- `state(name, target?)`: その操作の、出すか、使えるか、文言、絵を答える（表の関数に、今の状況を渡す）。
- コマンド係の今の関数（`addChild(node)` `toggleFold(node)` など）は、`run` の中身として残す。ほかの部品が読む窓口（`CommandsPort`）は、使われている物だけにする。
- ホストが実行する操作（`present` `openAsMarkdown` `help` `openRightSidebar` `exportPng` `exportPdf`）: `MapHost` に窓口 `commands: { run(name, node?): void }` を足し、コマンド係の `run` が同じ名前で渡す。ホストの中身は、今それぞれの入口がしている事と同じにする。
  - プレゼン: 今は、ヘッダーのボタンと Obsidian のコマンドは切り替え（`setPresenting(!isPresenting)`）、マップのメニューとペインのメニューは始めるだけ（`setPresenting(true)`）。2 つが同じ結果にならない場面が 1 つでもあれば、名前を 2 つ（`present` と `presentStart`）に分けて、今の動きを保つ。
  - ヘルプ: `toggleHelp(isMac())`（今と同じく、呼ぶたびに `isMac()` を読む）。マップが実行できるので、`MindMap` の `toggleHelp` を呼ぶ形でよい。
- クリップボード（3.4）: `menus.ts` の `copy(cut)` と `paste()`（`navigator.clipboard` の読み書き、失敗の知らせ `clipboardFailed`、順番: 文字を作る、書く、切り取りなら消す）を、`parts/clipboard.ts` へ移す。使う `navigator` は、今と同じ窓の物（`MenuContext.win` と `stage.win` が同じ窓であることを確かめる。違えば、今の窓を保つ）。`copy` `cut` `paste` のコマンドは、これを呼ぶ。Ctrl+C / X / V は、今と同じくブラウザの `copy` `cut` `paste` の出来事で動く（キーの表には足さない）。入力欄のメニュー（`showEditMenu`）は、今のまま。

### 3. 並びの表（`src/ui/rules/surfaces.ts`）と、端末の表

- `NODE_MENU`（組の並び。空の組は区切りごと出さない）、`MAP_MENU`、`VIEW_ORDER` は、全体の設計の Decisions 4 のとおり。
- 端末の表の 3 項目を、コマンドの名前の並びにする（値は今と同じ結果になる物）:
  - `header`（左から右へ）: PC とタブレットは `openSearch` `present` `expandAll` `collapseAll` `fit` `openAsMarkdown` `help`、スマホは `openSearch` `present` `fit` `openAsMarkdown`。`addAction` は後に足した物が左に来るので、並びの逆の順に足す（今の足す順と同じになる）。
  - `paneMenu`: PC とタブレットは `undo` `redo` `openAsMarkdown`、スマホは `undo` `redo` `present` `expandAll` `collapseAll` `openAsMarkdown` `help` `openRightSidebar`。節は今と同じ `pane`。
  - `mapButtons`: PC は無し、タブレットとスマホは 2 つの箱（`undo` `redo` と、`edit`）。箱とボタンのクラス名（`mind-sweeper-history` `mind-sweeper-history-button`、`mind-sweeper-edit-buttons` `mind-sweeper-edit-button`）は、並びの表に書く。
- `headerZoom` はそのまま。プレゼン中に残すボタン（`setButtons(keep, present)`）の決め方は、今のまま。
- `test/device.test.ts` の値を、新しい形に書き換える。

### 4. 描く側

- `obsidian/menus.ts`: ノードのメニューとマップのメニューは、並びを読んで `state` を引き、`run` を呼ぶ 1 つの関数にする。`Menu` に対する呼び出しの並び（`addItem`、`setTitle`、`setIcon`、`setDisabled`、`setSection`、`addSeparator`）は、今と同じになる（3.1 の控えと比べる）。今 `setDisabled` を呼んでいない項目には、呼ばない結果と同じになること。
- `obsidian/view.ts` を分ける: `view.ts`（開く、閉じる、読み書き、表示の状態）、`host.ts`（`MapHost` を作る。今の `view.ts` の後ろ半分）、`chrome.ts`（ヘッダーのボタン、倍率の表示、ペインのメニュー）。下のバーの見張り（`layout-change` `css-change`、body のクラスの見張り）は `bottom-inset.ts` へ。どれも 300 行を超えない。
- `parts/map-buttons.ts`: `history-buttons.ts` と `edit-buttons.ts` を 1 つの部品にする。DOM（2 つの箱、クラス名、`data-key`、`aria-label`、線画、`is-off` `is-on` `aria-disabled` `aria-pressed`）と、根に足す順は、今と同じ。薄くする条件は `state` の「使えるか」（`edit` はプレゼン中）。「編集」を入力中に押すと確定する動きは、この部品に残す（入力欄の持ち主の動きで、コマンドではない）。操作のテストが `canvas.parts.history` や `canvas.parts.editBar` を呼んでいれば、その名前を残す。
- `obsidian/plugin.ts`: `id` とコマンドの名前の対の表から登録する（`fit` `expand-all` `collapse-all` `search` `toggle-presentation`。今ある物だけ。`toggle-view` は今のまま）。名前の文言は、今の鍵と同じ物になること。
- `MindMap`: `run(name, node?)` と `state(name, node?)` を出す。メニューのための取り次ぎは消す。操作のテストと `obsidian` の層が呼ぶ名前は残す。

### 5. 単体テスト（3.1 と 3.2）

- 先に、今のコードの出力を控える: ノードのメニュー（1 つ選択のふつうのノード、子があって畳んだノード、根、コード、複数選択、複数選択で根を含む、PC とスマホ）、マップのメニュー（元に戻せる / 戻せない）、ペインのメニュー（3 つの端末）、ヘッダー（3 つの端末。足す順、絵、文言）、マップの上のボタン（3 つの端末）。項目ごとに、文言の鍵、絵、使えるか、節、区切りの位置。控えは、今の `showNodeMenu` などを、テストの土台の `Menu`（`test/obsidian-mock.ts`）で流して取る（一時の道具でよい。道具は残さない）。
- 残すテスト（`test/commands.test.ts`）: 並びの表とコマンドの表から作った項目の並びが、控えと同じ。どの並びも、表示の操作を `VIEW_ORDER` の順に持つ。キーの表のどの行の名前も、コマンドの表にある。
- 画面なしの型検査（`tsconfig.core.json`）に通る。

### 6. 構成の確かめ

- この段で足す決まりは無い（書ける `Editor` を読める場所の決まりは後半）。今ある決まり（端末の種類、`Platform`、層、部品）は、新しいファイルでも守る。`obsidian/chrome.ts` と `host.ts` は `obsidian` の層の決まりに従う。

## Risks

- メニューの項目の順・区切り・絵が変わっても、操作のテストは気付かない所がある（指のテストは自前のメニューを渡す）。3.1 の控えが頼りなので、控えは今のコードから機械的に取り、手で書かない。
- プレゼンの切り替えと「始める」の違い、ヘルプの Mac の判定を読む時、クリップボードの窓。どれも Decisions 2 に書いたとおり、今の動きを保つ。
- `view.ts` を分けるとき、Obsidian が呼ぶ関数（`onOpen` `onClose` `onPaneMenu` `onResize` `getViewType` など）は `view.ts` に残す。
