# 作りの覚え書き

Mind Sweeper を「なぜそう作ったか」「試してやめたこと」「実物でつまずいたこと」の控えです。コードを直す前に、触る所の節を読んでください。

- 動きの決まり（何がどう動くか）は、ここではなく `openspec/specs/` にあります。ここには書き足しません。
- ここに書くのは、仕様からは読み取れない作りの理由と落とし穴だけです。
- 「本人」は、このプラグインの持ち主（ug-kitamura）です。本人が実物を見て決めた値は、変える前に必ず確認します。

## ソースの構成

ソースは 4 つの層（`domain` `editor` `ui` `obsidian`）に分かれています。import は、上の層から下の層へだけ向けます（`obsidian` → `ui` → `editor` → `domain`）。層の決まり（依存の向き、外の物に触れる場所、部品どうしの import、1 ファイル 500 行）は、仕様 `architecture`（`openspec/specs/architecture/`）にあり、`npm run check:structure`（`test/check-structure.mjs`）が、`src/` の全部のファイルを例外なしで見ます。CSS のクラスと変数の接頭辞は `mind-sweeper-`（プラグインの id と同じ）。前の接頭辞 `hmm-` が `src/` と `styles.css` に残っていないことも、同じ確かめが見ます。

- `src/domain/` — Markdown と木の決まり。画面（DOM）も Obsidian も使わない（`tsconfig.core.json` の型検査が見る）。決まりを足す・変えるときは、単体テストも足す。
  - `tree.ts` 木の型、たどる・写す・比べる、id の引き継ぎ（`reconcile`）
  - `kinds.ts` 種類の決まり（`normalizeKinds`、`renumberAround`）
  - `operations.ts` 追加・削除・移動・貼り付け（`pasteNodes`）・記号の書き換え（`applyLine`）・チェックの切り替えと `settle`
  - `markdown/` 行単位の解析と書き戻し。ノードごとに元の行（`RawInfo`）を持つ。外からは `markdown/index.ts` を通して読む
    - `line.ts` 1 行の読み方と、入力欄の 1 行の読み分け（`parseLine`、`linePrefix`）
    - `marks.ts` 文字全体の書式（`toggleMark`、`hasMark`）と範囲の書式（`toggleMarkRange`）
    - `parse.ts` Markdown → 木、`serialize.ts` 木 → Markdown
    - `clipboard.ts` クリップボードの文字（`serializeNodes`、`parseClipboard`、`outlineToMarkdown`）
  - `layout.ts` 右側だけのレイアウト
  - `navigation.ts` 移動先の計算（上下の隣、右でいちばん近い子、見えている最後のノード、道筋）
  - `selection.ts` 複数の選択の並びの計算、取り除いたあとに選ぶノード
  - `search.ts` 検索の一致と、次に飛ぶ一致
  - `folds.ts` 折りたたみの覚え方（`data.json` に入る名前）
  - `icons.ts` ノードのアイコン（絵文字と線画の対応、`splitIcon` `toggleIcon`）
  - `media.ts` 画像と動画の埋め込みの読み方（`findMedia` `stripMedia`）
  - `links.ts` 裸のアドレスを表示のときだけリンクにする（`autolink`）
  - `names.ts` ファイルの名前の決まり。エクスポートする名前（`exportName`）、持ち込んだファイルの名前（`importName`）、使えない字、フォルダと名前をつなぐ、同じ名前に付ける番号
- `src/editor/` — 開いているノートの状態の持ち主と、木を変える命令。画面（DOM）も Obsidian も使わない。木・選択・折りたたみを変える道は、ここの命令だけ。命令を足す・変えるときは、単体テスト（`test/editor.test.ts`）も足す。
  - `state.ts` 状態（文書、索引、選択、元に戻す記録、下書き、見るだけのモード）と、命令の流れ（`EditorState`）。読み込み、選択、折りたたみ、元に戻す・やり直す
  - `editor.ts` 木を変える命令（足す、消す、コピー・切り取り・貼り付け、書式、アイコン、チェック、動かす）と、入力の確定（`finishLine` `finishBlock`）。外から使うのは、この `Editor`
  - `line-commit.ts` 1 行の入力をノードにどう反映するかの判断（`planLine`）
  - `history.ts` 元に戻す・やり直すの記録（100 回まで）
  - `input-rules.ts` 命令や画面の動きの前に、入力中の欄を「確定する・捨てる・そのまま」のどれにするかの表
- `src/ui/` — 画面と操作。ここでは `obsidian` を import しない（ブラウザ単体でテストするため）。木・選択・折りたたみは自分では書き換えず、`Editor` の命令を呼び、知らせを受けて画面を合わせる。
  - `mind-map.ts` まとめ役（`MindMap`）。部品を作ってつなぐ、根の要素のイベントを部品に配る、`editor` の知らせを画面と外側へ渡す（`refresh`）、外向きの口（`load` `getText` `handleKey` `setPresenting` `exportImage` `showMessage` など）
  - `stage.ts` 土台（`Stage`）。根の要素、ノードの要素の表（`views`）、位置の表（`pos`）、`editor`、設定。どの部品も使う物だけ
  - `ports.ts` 窓口の型。外への窓口（`MapHost`。目的ごとに 9 つ）と、部品どうしの窓口
  - `keymap.ts` キーとモードの表（`KEYMAP`）、表を引く（`findKey` `mapKey`）、Obsidian に登録するキー（`registeredKeys`）。画面を使わない
  - `text-field.ts` 入力欄の道具（`isImeKey`、`execInsert` `execDelete`、文字数で数えた範囲）。`keyCode` と `execCommand` は、ここだけ
  - `dom.ts` 画面の小さな道具（運ばれたファイル `carriedFiles`、重ねた部品の上の操作を止める `shield`）
  - `palette.ts` 右上のパネル、`search-bar.ts` 検索の欄、`viewer.ts` 画像と動画を大きく見せるモーダル、`help.ts` ショートカットキーの表（どれも、マップを知らない）
  - `export-image.ts` マップを絵にする（`renderWorld`）、PNG と PDF の中身（`pngBytes` `pdfBytes` `buildPdf`）
  - `icon-svg.ts` 道具の線画と、線画を画面に入れる `setSvg`
  - `i18n.ts` 日本語・英語の文言
  - `parts/` — 部品。マップの状態を持つ物。ほかの部品とまとめ役を import しない（型だけでも。`check:structure` が見る）。冒頭の `Needs` に、使う相手と口を書く
    - `node-renderer.ts` ノードの要素を木に合わせる、選択の印、縦に長いコード・引用・表の開閉の覚え
    - `node-media.ts` サムネイル、モーダルを開く
    - `edges.ts` 線
    - `layout-runner.ts` 大きさを測る、置く、動かす。次に見せるノード・中央に置くノードの予約
    - `viewport.ts` 倍率、送る、合わせる、ホイール、外側に覚えてもらう表示の状態
    - `inline-editor.ts` 1 行と複数行の入力欄、`field-range.ts` 入力欄の範囲と書式とメニュー、`link-suggest.ts` 「[[」の候補
    - `keyboard.ts` キーの振り分け（表を引く順、働きの中身）、メニューのキーの見張り
    - `pointer.ts` 押す、運ぶ、長押し、右クリック
    - `clipboard.ts` コピー・カット・貼り付け、`file-drop.ts` ファイルとリンクの持ち込み
    - `commands.ts` 画面からの命令（`Editor` の命令に、見える位置に入れる・入力を始める・知らせる、を足した物）。キー、ポインター、メニュー、パネルが同じ命令を呼ぶ
    - `tool-panel.ts` パネルと、選んでいるノードの映し
    - `messages.ts` 右下のメッセージ
    - `search-controller.ts` 検索（飛ぶ、件数、色づけ）
    - `exporter.ts` エクスポートする枝を絵にする段取り
- `src/obsidian/` — Obsidian とのつなぎ。`obsidian` と `electron` を import できるのは、この層だけ。
  - `plugin.ts` プラグインの本体。ビュー、設定の画面、コマンド、ファイルのメニューの項目を登録する。Markdown の表示とマップの表示の切り替え
  - `stored-data.ts` 覚えておく物（`data.json`）の持ち主 `StoredData`。設定、ファイルごとの折りたたみと表示の状態（300 ファイルまで）、名前の変更と削除への追従。項目の名前と形は、前の版と同じに保つ
  - `settings-tab.ts` 設定の画面
  - `view.ts` `TextFileView` を継承したビュー。開く、閉じる、読む、書く、名前の変更、キーのスコープ登録と、マップへの窓口（`MapHost`）のつなぎ。プラグインの本体は知らず、小さな窓口（`ViewOwner`）だけを使う
  - `menus.ts` ノードのメニューと、入力欄のメニュー
  - `presentation.ts` プレゼンの画面（まわりを隠す目印、全画面、ヘッダーのボタン）。プレゼン中かどうかは持たない（持ち主は `editor` の見るだけのモード）
  - `file-import.ts` ファイルの持ち込み（保管庫へのコピー、保管庫の中のファイルの見分け、リンクの書き方）と、Obsidian の中のドラッグで運んでいるファイル（公開されていない `app.dragManager` から読む）
  - `export-save.ts` エクスポートした絵の保存（ノートと同じフォルダ、または保存のダイアログ）
  - `link-suggestions.ts` 「[[」の候補（ノートの名前の検索）
  - `vault-paths.ts` ノートのあるフォルダ（`folderOfFile`）、保管庫の中の空いているパス（同じ名前に番号を付ける）、保管庫の PC の上での場所
  - `desktop.ts` デスクトップ（Electron）でだけ使える API（全画面、保存のダイアログ、落としたファイルの場所）を、型を付けて取り出す
- `src/main.ts` — ビルドの入り口。`obsidian/plugin.ts` のプラグインを出すだけ
- `styles.css` — 色や文字サイズは Obsidian のテーマ変数を使う
- `test/` — 単体テスト（`markdown.test.ts` `domain.test.ts` `editor.test.ts` `keymap.test.ts`。`run-unit.mjs` がまとめて流す）、構成の確かめ（`check-structure.mjs`）、ブラウザでの操作テスト（`e2e.cjs`。Obsidian API の代用品 `obsidian-mock.ts` の上で動かすので、Obsidian 本体での動作は保証しない）、実際のノートでの完全一致の確かめ（`roundtrip-files.ts`）

仕様（`openspec/specs/`）ごとの、主に受け持つファイル:

| 仕様 | 主なファイル |
| --- | --- |
| `markdown-node-mapping` | `domain/markdown/`、`domain/tree.ts`、`domain/kinds.ts`、`domain/operations.ts`、`editor/` |
| `keyboard-operations` | `ui/keymap.ts`、`ui/parts/keyboard.ts`、`ui/parts/commands.ts`、`ui/parts/inline-editor.ts`、`ui/parts/field-range.ts`、`ui/parts/clipboard.ts`、`domain/navigation.ts`、`domain/selection.ts` |
| `pointer-operations` | `ui/parts/pointer.ts`、`ui/parts/viewport.ts`、`obsidian/menus.ts` |
| `map-appearance` | `ui/parts/node-renderer.ts`、`ui/parts/edges.ts`、`ui/parts/layout-runner.ts`、`domain/layout.ts`、`styles.css` |
| `tool-palette` | `ui/parts/tool-panel.ts`、`ui/palette.ts`、`domain/icons.ts` |
| `search` | `ui/parts/search-controller.ts`、`ui/search-bar.ts`、`domain/search.ts` |
| `media` | `ui/parts/node-media.ts`、`ui/viewer.ts`、`domain/media.ts` |
| `file-import` | `ui/parts/file-drop.ts`、`obsidian/file-import.ts`、`domain/names.ts` |
| `messages` | `ui/parts/messages.ts` |
| `presentation` | `obsidian/presentation.ts`、`obsidian/view.ts`、`editor/state.ts`（見るだけのモード）、`ui/keymap.ts`（プレゼン中のキー） |
| `export` | `ui/parts/exporter.ts`、`ui/export-image.ts`、`obsidian/export-save.ts`、`domain/names.ts` |
| `obsidian-integration` | `obsidian/plugin.ts`、`obsidian/view.ts`、`obsidian/stored-data.ts`、`obsidian/settings-tab.ts`、`obsidian/link-suggestions.ts`、`domain/folds.ts` |
| `distribution` `documentation` | ソースの外（`.github/`、`package.json`、`README.md` など） |

## Markdown と木（`domain/markdown/` `domain/tree.ts` `domain/kinds.ts` `domain/operations.ts`）

- 木を変える操作のあとは、必ず `ops.settle`（書き出して読み直し、id を引き継ぐ）を通す。マップとファイルの読み方が食い違わないようにするため。
- 変更していないノードは、元の行（`RawInfo`）をそのまま出力する（Git の差分を最小にするため）。
- 区切り線（`---` など）は、種類 `rule`。子を持てず前後を空行で書く点はブロックと同じなので `isBlock` に入れ、複数行のブロックだけの決まり（複数行の入力欄、長い物の省略、表と引用の中の埋め込み）は `isMultiline` で分ける。
- 区切り線の置き場所は、ふつうの文と同じ（いちばん深い開いている見出しの子。項目の中なら、その項目の子）。後ろに何が続くかや、ノートのどこにあるかで、別の並びへ移す決まりは、1 つも置かない（本人、2026-12-25 14:16「例外的な処理を無くし一貫性を重視する」、14:46「正確でなくても一貫性を重視します」）。`## A`、文、`---`、`## B` の線は、A の子のいちばん下に出る。
- やめた読み方: 線を「見出しどうしの切れ目」として、次の見出しと同じ並びへ移す（最後の「線 + 締めの文」は、いちばん上の並びへ上げる）。Markdown には、線がどの階層の切れ目かを書く方法が無いので、前後の形から当てる決まりになり、線の前後のノードを足す・動かす・消すたびに答えが変わる。1 本目の線を見出しの手前へ動かすと、2 本目の線と後ろの項目がいちばん上の並びへ飛んだ（本人が実物で見つけた、2026-12-25）。移すのを線そのものだけにした形も試したが、本人「複雑なことをやろうとすると、おかしなことになりますね」で、移す決まりを全部外した。
- 見出しの並びで、見出しより後ろに置いた線は、`normalizeKinds` では直さず、`settle` の読み直しに任せる: すぐ前の見出しの中（その枝で、いちばん後ろにある見出しの子の末尾）に入る。文や項目なら見出しに変えて場所を保つが、線は見出しになれないので、場所が変わる。置けないと断る案（コードや表と同じ）は取らない（見出しの間に線を引きたい人には、同じ行になる場所に入れて知らせるほうが、望みに近い）。読み直しで親が変わったノードの id は、`settle` の `adoptMoved` が引き継ぐ（選択が外れないように）。入った先がたたんであれば、開く（`editor/state.ts` の `commit`）。
- 土台の決まり: 木を変える命令は、操作したノードとその子孫のほかの親を変えない。読み直した形でも同じ。例外は無い（本人、2026-12-25「ノードを動かすことによって、それとは別のノードが勝手に動くのは基本あってはならない」。仕様 `markdown-node-mapping` の「操作していないノードは動かさない」）。置いた場所に書けない種類のノードは、場所ではなく種類を変える。種類を変えられない区切り線だけは、操作したその線が、読まれる場所へ動く。ランダムな操作のテスト（`test/markdown.test.ts` の `randomEdits`）が、操作のたびに「操作したノードのほかは、線も含めて、親が変わらない」「読み直しで親が変わるのは、見出しの中に入る線だけ」を見張る。Markdown の読み方に決まりを足すときは、この見張りが通る形（ノードの場所を、その行より前の見出しと字下げだけで決める）にする。
- 見張りが見つけた穴 2 つ: (1) 文のすぐ下の `---`（文として読む）に子を足すと、バレット `- ---` として書かれ、読み直すと区切り線になって、子がよその親の下に出ていた。バレットにすると区切り線として読まれる文字のノードは、バレットにせず区切り線にする（`kinds.ts` の `setKind`）。区切り線は子を持てないので、子を足す操作は断る。(2) 見出しを、線のすぐ前へ動かすと、後ろの線が、その見出しの中に入った。動かした見出しが、見出し以外より前に入ったら種類を隣に合わせる決まりを、後ろが線だけのときにも当てる（`normalizeKinds`）。
- 線の見た目は、枝と同じ色・太さの点線で、親からの枝も点線にする（本人、2026-12-25「接続線と同じ太さ」「点線」「グレー系」。最初はアクセント色の太い線だった）。線そのものは、DOM ではなく、枝と同じ SVG の線として描く（`ui/parts/edges.ts`。親からの曲線に続けて、ノードの幅だけ横へ引く）ので、枝と線がつなぎ目の無い 1 本の点線になる。DOM の側は高さ 0 で、幅と選択の色とクリックを受ける場所だけを持つ。長さは、同じ親の下の、線でないノードのうち、いちばん幅の広い物（`layout-runner.ts` の `sizeRules`。無ければ CSS の既定の 144px。96px〜480px に収める。値は AI の案、本人「極端に長くなったり、短くなるのを防ぐ」）。
- 文のすぐ下の `-` だけの行（下線式の見出し）は、線にしない。マップで書いた線は、前後に空行を入れて書くので、下線としては読まれない。
- ルートは仮想ノードで、中身はファイル名。「本文」という別枠は無い。
- チェックは、バレット・番号の属性（`MapNode.checked`）として持つ。種類は増やさない。
- 飛び階層（`#` の直下の `###` など）は `MapNode.skip` として持ち、動かさない限り正規化しない。
- 置き場所に書けない種類の変換は `normalizeKinds` にまとめてある。番号の振り直しは `renumberAround`（変更のあった並びだけ）。
- 種類の切り替えは、専用のキーやメニューを置かず、入力欄の行頭の記号を確定時に読み直す（`parseLine` → `ops.applyLine`）。
- 空のまま確定した文の仮の文字「...」は `EMPTY_TEXT`。特別扱いしない、ふつうの文。空のノードに「（無題）」は出さない。
- 空白だけの行をノードとして読まないのは、ほかの道具が残した字下げだけの行で、空のノードが並ぶため（本人、2026-12-23）。
- 入力中の新規ノード（draft）は、確定するまでファイルに書き出さない。
- 新しく書く入れ子の行の字下げは、3 つの単位（`IndentUnit`: タブ、空白 4 つ、空白 2 つ）。文書（`MapDoc`）が、ノートから読んだ `indent`（入れ子が無ければ `null`）と、設定の `defaultIndent` を別々に持つ。分けたのは、マップを開いたまま設定を変えたときに、取り違えないため。書き出しは `indent ?? defaultIndent`（本人、2026-12-24「ノートの字下げに合わせるようにした方が良い」。既定はタブ）。
  - 読み方は、入れ子の行の多数決（`parse.ts` の `unitOfLine`）。同じ数なら先に出たほう。前の「どこかにタブがあればタブ」は、3 つの単位を同じ決まりで扱うためにやめた。
  - 番号つきの下は、空白 2 つの単位でも親の中身の桁（`1. ` なら 3 桁）まで字下げする（Markdown の決まり）。だから 3 桁は「空白 2 つ」に数え、番号の幅とちょうど同じ 4 桁以上（`10. ` の下の 4 桁）は数えない。
  - 単位を使うのは、子の無い項目に初めて子を書くときだけ。兄弟がいる所は、兄弟の字下げに合わせる（前から同じ）。
  - 設定の値は `MapOptions.defaultIndent` → `MindMap` → `EditorState.setDefaultIndent` と渡り、`parseMarkdown` の 3 つ目の引数と `settle` で引き継ぐ。単体テストの多くは、前からの形（空白 2 つ）を渡して流している。
- バレットの記号と番号の区切りは、すぐ上の兄弟、すぐ下の兄弟、親の順に借りる（`kinds.ts` の `borrowMarker`）。無ければ `-` と `.`。借りる相手は広げない（本人、2026-12-24「それ自体は問題なさそうでした」）。
- コメント（`<!-- -->` と `%% %%`）は、ブロックの仲間の種類 `comment`（`isBlock`）。コード・引用・表の仕組み（元の行を控える、複数行の入力欄、子を持てない、置き場所の決まり）をそのまま使う。
  - 読むのは `line.ts` の `commentEnd`: 字下げの後ろが `<!--` か `%%` で始まり、閉じていて、閉じたあとに（別のコメントのほかは）文字が続かないものだけ。閉じていないコメントでノートの残りをのみ込まないため、後ろに続く文を隠さないため。
  - 見分けは、ほかの読み方より先（リストの「続きの行」の判定よりも先）。中の `# ` や ``` を、見出しやコードの始まりにしないため。コメントは字下げに関わらず、閉じる記号まで続く（コードの囲みと同じ）。
  - コードとコメントは、中を Markdown として読まない（`isVerbatim`）: 埋め込みをサムネイルにしない、範囲の書式を出さない。
- 試してやめたこと:
  - 字下げだけの文で階層を表す案。作って本人が実物で試し、やめた（2026-12-23。閲覧表示や GitHub で階層が見えず、表・引用・コードの下にも置けない。コミット da1677a に残っている）。
  - 子として足すノードを「子の見出しの手前に入れて種類を保つ」案。置く場所（必ず子の末尾）を優先することにした（本人、2026-12-23）。
  - 項目の下の既定の種類を文にする案。項目の下の字下げした文は、Markdown では親の文の続きとして読まれるので、バレットにした（本人、2026-12-22）。

## 見た目（`styles.css` `domain/layout.ts` `ui/parts/` の `node-renderer.ts` `edges.ts` `layout-runner.ts` `viewport.ts` `messages.ts`）

- 下線は、枝と同じ SVG のパスとして 1 本で描く（HTML の枠線と別々に描くと、つなぎ目がずれる）。大きさは端数のまま測り、100% のときは位置を整数にそろえる。
- 枝は、両端で水平になる 3 次ベジェ曲線 1 本。制御点の位置は上下の離れ方で変える（`curve`。近い相手は幅の 5 割、離れた相手は 7.8 割。9 割では丸すぎると本人。全部を大きくすると、近い相手が途中で折れて見える）。親子の横の間隔は 36px。
- 見出しの折りたたみの丸は、枠の右の線（1px）をまたぐように、中心を線の外側の端から 3px 外に置く（`right: -13px`）。本人が実物を見ながら 0.5px 刻みで決めた値（2026-12-24）。小さな丸は 8px なので、これより右では、丸の左に線が見える。ルートと、枠の無いノードの丸は、端から 4px 外のまま。
- 文字の大きさをそろえるため、Obsidian やテーマが、描いた Markdown（`.markdown-rendered`）や表・段落・引用に付ける大きさ・書体・行の高さは打ち消す。コードだけは等幅で 0.9 倍（等幅の文字は同じ大きさでも大きく見える。本人の指摘、2026-12-22）。ルートだけ少し大きくするかは、本人が使ってから決める。
- バレットの丸は SVG の円（0.3em。0.4em でも 0.34em でも大きいと本人）。CSS の角丸の四角で描くと、大きさが画素の端数のときに楕円になる（本人の実物で起きた、2026-12-23）。上下の位置はベースラインから測る（中心が 0.38em 上。`vertical-align: 0.23em`）。色は `--text-muted` と `--text-faint` を 65:35 で混ぜたグレー（`--text-muted` そのままでは濃いと本人）。番号は文字の 0.92 倍。
- チェックの四角は自前の SVG。Obsidian のアイコン（`setIcon`）は使っていない。
- 1 行の長さは文字数で決め、CSS では `em` にする（設定 `nodeMaxChars`）。以前の `nodeMaxWidth`（px）は読み込み時に捨てる。
- 選択の色は `--text-selection` を 6 割に薄めた色。行内のコードの四角は、文字の色を 6% 重ねた半透明。ハイライトは `--text-highlight-bg`。
- 見出しの枠の太さを `#` の数で変える案は、試して本人が元に戻した。
- ルートの折りたたみを保存するときの名前は `\u0000`。
- コード・引用・表の入力欄の幅は、同じ書体の見えない写し（`.mind-sweeper-block-mirror`）で測り、打つたびに `width` を付け直す。
- 縦に長いコード・引用・表の伸び縮みを `↑` `↓` に割り当てないのは、上下の移動が止まるため。伸ばした状態は `expanded` に、開いている間だけ覚える。
- 中央に置いたノードは 1.5 秒のあいだ中央に保つ（`centerKeep`）。開いた先のサムネイルがあとから読み込まれて、ノードの幅が変わるため。選択が移るか、ドラッグやホイールで動かしたらやめる。
- 設定「アニメーション」（`animate`）は、ノードの位置の動きと、右下のメッセージのフェードの両方を切り替える。
- 知らせは、すべてマップの右下のメッセージ（`MindMap.showMessage`。中身は `parts/messages.ts`）に出す。Obsidian の通知（`Notice`）は使わない（本人、2026-12-24「メッセージは全て右下に揃えます」）。外側は `view.ts` の `message` から出す。出す場面と出さない場面の一覧は `openspec/specs/messages`。本人の方針は「過度な表示は控える」なので、成功の知らせを足すときは、先に本人に聞く。
- 置いた場所に合わせて種類が自動で変わったとき（見出しを項目の子に置くとバレットになる、など）と、命令が置いた所と違う親の下にノードが出たときは、右下に知らせる（本人、2026-12-25）。数えるのは `editor/state.ts` の `commit`: 種類は、命令の前の木と、読み直したあとの木を id で比べる（`domain/kinds.ts` の `kindChanges`）。場所は、読み直す前の木（命令が置いたとおり）と、読み直したあとの木で、全部のノードの親を比べる（`domain/placement.ts` の `displaced`）。見出しの後ろに置いた区切り線が、すぐ前の見出しの中に入ったときは、その文。そのほかのノードは、決まりの上では動かないが、動いたら数を知らせる（黙って動かさない）。変換の道がいくつあっても 1 か所で拾え、新しく足したノードと、元に戻す・やり直すは、数に入らない。本人が書き直したノード（`finishLine` が id を渡す）は数えない。文を作るのは `ui/notices.ts`（editor は、変わり方と数だけを渡す）。
- 同じ文の箱は重ねない（`timedMessages`。時間で消える箱どうしに限り、出ている箱の時間を数え直す）。置けない移動を繰り返したときに、箱が積み上がらないようにするため。箱がまだ画面にあるか（`isConnected`）も見る。
- 「全体を表示」（`Viewport.fit`）は、ズームの下限と上限（20%〜250%）まで合わせる。初めて開くノート（`restoreOrFit`）は、50%〜100% のまま（小さなマップを、開くたびに大きく拡大しない）。本人、2026-12-24「全体表示をクリックしたときのサイズが小さい」「ズームの上限と下限が決められているので大丈夫と思います」。
- ペーンの大きさが変わったら、中央に見えていた点を中央に保つ（`Viewport.resized`。レイアウトのたびに大きさを受け取り、差の半分だけずらす）。覚えている表示の状態（`ViewState`）が「中央の点」なので、それにそろえた。ペーンの大きさを読んで合わせた所（`fitView`）は、そのときの大きさを控える（あとで来る大きさの知らせで、2 重にずらさないため）。
- コメントのノードは、Markdown の描画を通さず、文字をそのまま入れる（`node-renderer.ts`。描くと消えて、空のノードに見えるため。本人、2026-12-24）。色は `--text-faint`、空白と改行はそのまま、合字は切る（`-->` が矢印の字に変わるフォントがあるため）。項目や見出しの文字がコメントだけのとき（`isCommentOnly`）も、同じに薄く見せる（種類は変えない）。記号（`<!-- -->`）を通常の表示でも残すのは、薄い色だけではコメントと気づきにくいため（本人、2026-12-24）。
- 文の途中のコメントは、描く前に目印（`domain/comments.ts` の `markComments`）に置き換え、描いたあとで薄い色の文字（`.mind-sweeper-comment`）に差し替える（`placeComments`。表・引用のサムネイルと同じやり方）。HTML に書き換えて描画に渡す案は、中の記号を 1 文字ずつ逃がす必要があるので取らない。
- プレゼン中は、コメントを見せない（本人、2026-12-25）。文の途中のコメントは CSS で消す。コメントのノードと、文字がコメントだけで見せる子の無い項目・見出しは、ノードの印 `hidden`（editor が見るだけのモードの出入りで付け外しする）で、`visibleKids` から外す。描く・置く・矢印・範囲の選択が、同じ 1 か所で効く。CSS だけで消す案は、置き場所と線が残るので取らない。文字がコメントだけでも、見せる子があれば残す（文字の無いノードの下に子が見える。本人、2026-12-25「あるべきノードが予期せず見えなくなるのはリスクが大きい」）。
- 文字がコメントだけの項目・見出しには、書式とアイコンを付けない（`EditorState.markTargets`、入力欄の `formats`）。付けると、コメントだけの文字でなくなって見えなくなるため。
- コメントの編集に入ったときのカーソルは、中身の末尾（閉じる記号の手前）。長押しは、記号を除いた中身だけを選ぶ（`line.ts` の `commentInner`。`inline-editor.ts` と `pointer.ts` が使う。本人、2026-12-24）。

## キーと入力（`ui/keymap.ts` `ui/text-field.ts` `ui/parts/` の `keyboard.ts` `inline-editor.ts` `field-range.ts` `link-suggest.ts` `clipboard.ts`）

- マップが受け取るキーは、`ui/keymap.ts` の表（`KEYMAP`）に 1 行ずつ書く。キーを足す・変えるときは、表を直す（Obsidian への登録は、表から作られる）。表を引く順（モーダル → 検索 → 編集中 → プレゼン中 → ふつう）と、働きの中の場合分け（`Esc`、`Backspace` など）は `parts/keyboard.ts`。日本語入力の打ち始めと、1 文字のキーで編集に入る決まりは、表のあとの決まりとして `keymap.ts` の `mapKey` に 1 か所。入力欄の中だけのキー（確定、取り消し、候補の上下、複数行の欄の改行と字下げ）は、表ではなく `parts/inline-editor.ts`。
- プレゼン中の「止めるだけ」の行は、修飾キーを問わない書き方（`"*"` など）がある。前のコードが、修飾キーを見ずに止めていたのを、そのまま写した。
- 新しいキーを決めるときの注意: 本人の PC では `Ctrl+Enter` と `Alt+矢印` が OS 側の別の役割に割り当て済みで、`Ctrl+L` は `F5` として届く。これらは避ける（`Ctrl+L` はほかの人向けに残してある）。
- 日本語入力の変換確定の `Enter`（`isComposing` / keyCode 229）では確定しない。選んだまま日本語入力で打ち始めたら、空の入力欄で編集に入る（keydown の既定の動作は止めない）。`keyCode` を見るのは `isImeKey` だけ。
- コピー・カット・貼り付けは、キーではなく DOM の `copy` `cut` `paste` のイベントで扱う。`Scope` に `Ctrl+C` などを登録しない（登録して既定の動作を止めると、イベントが出ない）。
- クリップボードの文字は `serializeNodes`。貼り付けは `ops.pasteNodes`。このマップでコピーした物は、文字を読み直さず、コピーした時の木を使う（`editor/editor.ts` の `lastCopy`）。記号の無い字下げだけの文字は `outlineToMarkdown` でバレットの入れ子にする（本人が FreeMind からの貼り付けの決まりを変えるかもしれないので、この関数だけ切り離してある）。
- 右クリックのメニューの切り取り・コピー・貼り付けは `navigator.clipboard` を使い、結果はキーと同じにする（`copyText` `cutText` `pasteText`）。
- メニューのキー（アプリケーションキー、`Shift+F10`）は、keydown では開かない。キーを離したあとに届く contextmenu を右クリックと同じ所で受けて 1 回だけ開き、届かない環境では 150ms 待ってから開く（keydown で開くと、Windows ではあとから来る contextmenu でメニューが閉じ、押しっぱなしで何枚も重なる）。
- 選択は「最後に選んだ 1 つ」（`selectedId`、キーの操作の相手）と、複数選んでいる間だけ持つ「選んだ順の並び」（`picked`、末尾が `selectedId`）。持ち主は `editor` の層（`EditorState`）。
- 範囲の書式（`toggleMarkRange`）のあとの入力欄の書き換えは、変わった所だけを `execCommand` で打ち直す（入力欄の「元に戻す」に残すため）。`execCommand` を使うのは `execInsert` `execDelete` だけ。
- 入力中の右クリックのメニューは外側（`showEditMenu`）が開く。開いている間は `editHold` に範囲を覚え、フォーカスが外れても確定しない。右ボタンの mousedown は既定の動作を止め、選んでいた範囲を保つ。入力中のメニューの「貼り付け」は、最初は「載せない」だったが、範囲を選んでいないときだけ押せる形にした（本人、2026-12-23）。
- 入力中の `[[` の候補は、一覧の中身を `MapHost.links.suggestLinks` で外側に頼む。入れる文字は `generateMarkdownLink`（Obsidian の設定に従う）。
- コード・引用・表に子を足す・上に貼る操作を、通知なしで何もしない形にしたのは、本人が「通知は邪魔」としたため。通知するのは `Ctrl+矢印` での移動だけ。

- 長押し（`LONG_PRESS_MS` = 0.5 秒）で編集に入る（`onLongPress`）。タイマーは `press.timer` に持ち、ドラッグになったとき（6px）と `cancelPress` で止める。入ったら `press` を消すので、離してもクリックの動き（開閉）は起きない。子のあるノードは、クリックが開閉なので、マウスでの編集の入り口はこれと右クリックのメニューだけ（本人の要望、2026-12-24）。ルートは、意図せず名前を変えないよう `F2` だけのまま。
- 長押しで選ぶ範囲は、記号（`linePrefix`）の後ろから末尾まで。押した時点では入力欄ではなかったので、離すまでのマウスの動きで範囲が崩れることがあり、`pointerup` でもう一度選び直す（その前に打ち始めていたら、しない）。

## アイコンとパネル（`domain/icons.ts` `ui/icon-svg.ts` `ui/palette.ts` `ui/parts/tool-panel.ts`）

- アイコンは `domain/icons.ts` の 18 個。マップでは専用の要素（`.mind-sweeper-icon`）に線画を描く。線画の元が lucide に無い絵文字は入れない（本人、2026-12-23。追加は lucide の名前で指定される）。チェックは `- [x]` の四角と紛れないよう、囲みの無い ✔ にした。
- 線画は `setSvg`（SVG として読んだ要素を写す）で描く。`innerHTML` は使わない。
- パネルの開閉は `data.json` の `paletteOpen`（全ノート共通）。パネルと検索の欄は `shield` で、マップの操作（移動、選択）とフォーカスの移動を止める。
- ヘッダーのボタンは `addAction` で足す。あとに足した物ほど左に並ぶ。
- ヘルプのボタン（本人、2026-12-25。「Markdown として開く」と 3 点メニューの間）は、いちばん先に足す。絵は丸の中の「?」。lucide が名前を変えてきた（`help-circle` → `circle-help` → `circle-question-mark`）ので、`obsidian/view.ts` の `helpIcon` が、Obsidian の `getIcon` で、ある名前を新しい順に探す。プレゼン中は残さない（`setButtons` に渡さない）。
- ショートカットキーの表（`ui/help.ts`）は、まとめ役が持つ（`MindMap.toggleHelp`）。ウィンドウの中央、幕は画像と動画のモーダルと同じ色（本人の指定。右上だとアイコンのパネルと重なる）。開いている間は、まとめ役のキーの入り口が表に渡し、表は `Esc` だけを受ける。表の中身（`HELP_SECTIONS`）は README の「キーの早見表」と同じ行で、キーを足す・変えるときは両方を直す。表に、キーの表（`KEYMAP`）に無いキーを書くと、単体テストが失敗する。mac では `Ctrl+` を `⌘` と書く。
- 色は本人の方針で 1 色（カラフルにしない、デザイン重視）。

## 検索（`domain/search.ts` `ui/search-bar.ts` `ui/parts/search-controller.ts`）

- キーワードの色は、CSS Custom Highlight API（`::highlight(mind-sweeper-search)`）で塗り、描いた DOM は書き換えない。書式の境目をまたぐ一致は色が付かない。
- 色をオレンジにしたのは、`==ハイライト==` の黄色と見分けるため（本人の心配）。
- 飛ぶ処理は `jumpTo`（先祖を開いて選び、`centerId` で中央に置く。倍率は変えない）。モーダルの前後の切り替えも同じ道を通る。

## 画像と動画（`domain/media.ts` `ui/viewer.ts` `ui/parts/` の `node-media.ts` `file-drop.ts`）

- ファイルの場所は外側に聞く（`MapHost.resources.resolveMedia`）。見つからない物、ルート、コードブロック、行内のコードの中は、外側の描画に任せる。
- 動画は最初のコマ、gif は 1 コマ目をキャンバスに写して、動かないサムネイルにする。
- 表と引用の中の埋め込みは、外側に描かせる前に記法を目印（私用領域の文字 U+E000 と U+E001 で挟んだ番号）に置き換え、描き終わってからサムネイルに差し替える（`placeThumbs`。Obsidian が埋め込みをどう描くかに頼らない）。
- モーダルは `document.body` に置く（ウィンドウ全体に重ねるため）。大きさの変更は `viewer.ts` の `resize`（`width` `height` を px で付け、前後に切り替えたら消す）。▶ の大きさは `watchPlaySize` が `ResizeObserver` で見て、枠に `--mind-sweeper-play-size` を付ける。
- コピーの知らせは、1 回の持ち込みにつき 1 つ（`obsidian/file-import.ts` の `importFiles`。最初の名前と「、ほか n 個」）。「コピーしています…」は、0.5 秒（`COPYING_WAIT_MS`）たっても終わらないときだけ出し、終わったら同じ箱を結果に変える（すぐ終わるコピーで出すと、ちらつくだけ）。
- 外のファイルの取り込みは `parts/file-drop.ts` の `addFiles`（編集中は `insertFiles`）。コピーと、ノードに書く文字（画像と動画は埋め込み、ほかはリンク）を作るのは外側（`MapHost.files.importFiles` → `view.ts` の `copyIntoVault` と `linkTo`）。コピー先をノートと同じフォルダにしたのは、本人の言う「作業フォルダ」をそう読んだため（設定にはしていない）。ノードは、貼り付けと同じ道（`pasteText`）で足す。決まりは `openspec/specs/file-import`。
- 埋め込みかリンクかは、拡張子（`mediaKind`）だけで決める。`fileManager.generateMarkdownLink` は、ノート以外に `!` を付けて返すので、いったん除いてから、画像と動画にだけ付け直す（`linkTo`）。PDF や音声は Obsidian なら埋め込めるが、本人の指定でリンクにしている。
- Obsidian のファイルの一覧からのドラッグは、ブラウザのファイル（`dataTransfer.files`）を運ばない。運んでいる物は `app.dragManager.draggable`（`type` が `file` `files` `link` `folder`）にあるので、そこから読む（`obsidian/file-import.ts` の `draggedVaultFiles`。Kanban なども同じ所を読んでいる）。公開の API ではないので、形を 1 つずつ確かめ、読めなければ何もしない。1.16.1 からの `getDraggable(event)` があれば、そちらを使う。`dataTransfer` の `obsidian://` の URL を読む案は、`dragover` の間は中身が読めず、落とす先の色を変えられないのでやめた。
- 上のドラッグでは、`dragover` は `preventDefault` だけにして伝わりは止めず（Obsidian が運んでいる物の表示を続けられるように）、`dropEffect` も決めない（運ぶ側の `effectAllowed` と合わないと落とせなくなる）。`drop` は外のファイルと同じく `stopPropagation` もする。実物ではまだ確かめていない（`docs/verification.md`）。
- ドロップと貼り付けの中のフォルダは、`webkitGetAsEntry().isDirectory` で見分けて除く（`carriedFiles`）。除かないと、中身を読めずに「取り込めませんでした」の通知が出る。
- 裸のアドレスのリンクは、描く前に `<…>` で囲んで外側に渡すだけ（`domain/links.ts` の `autolink`）。ファイルも入力欄も元のまま（本人の心配: ただの文字として書いた物を書き換えたくない）。

## プレゼンモード（`obsidian/presentation.ts` `obsidian/view.ts` `ui/mind-map.ts` `ui/keymap.ts`）

- プレゼンの画面（`obsidian/presentation.ts` の `PresentationScreen.show`。呼ぶのは `obsidian/view.ts` の `setPresenting`）が、ペーンから `body` の手前までの先祖に `mind-sweeper-present-path` を付け、目印の無い兄弟を CSS で隠して、ペーンをウィンドウいっぱいにする。`position: fixed` で重ねる案は、Obsidian のペーンの `contain` と重なりの順に左右されるので取らない。ヘッダーに残すボタンは `mind-sweeper-present-keep`。
- マップ（`MindMap.setPresenting`）は読み取り専用で、入り口ごと（キーの表の場面 `present`、クリック、ドラッグ、メニュー、クリップボード、ファイルのドロップ）に止め、さらに `editor` の層の命令の流れ（`EditorState.mutate`、下書きを足す所、`prepareEdit`、`undo` `redo`）でも止める。
- リンクは CSS（`pointer-events: none`）で押せなくし、ノードのクリックとして扱う。
- `Esc` の順番（検索とモーダルが先、最後にプレゼン）は、キーの働き `exitPresent`（検索の欄が出ていれば閉じ、出ていなければ `MapHost.presentation.exit`）で守る。
- プレゼン中かどうかの持ち主は、`editor` の見るだけのモード 1 つ。ビューの `isPresenting` は、マップ（`MindMap.isPresenting`）を読むだけで、別の印を持たない（前は、ビューとマップが別々に持っていて、合わせる行が要った）。プレゼンの画面が持つのは、画面の側の事（目印のクラス、こちらで全画面にしたか、ヘッダーのボタン）だけ。
- 全画面は `obsidian/presentation.ts` の `setFullScreen`（ペーンのいるウィンドウの `electronWindow`、無ければ `remote.getCurrentWindow()`）。こちらで全画面にしたときだけ、終わるときに戻す（`madeFullScreen`）。HTML の `requestFullscreen` は使わない（`Esc` をブラウザが先に取り、検索とモーダルを先に閉じる順番が守れない）。
- プレゼン中は `body` に `mind-sweeper-presenting` を付け、Obsidian が描くウィンドウのボタン（`.titlebar-button-container`）を隠す。Obsidian のクラス名に頼っている。
- 終了のボタンは lucide の `pause`（本人、2026-12-24。最初は `square`）。
- 入るときも終えるときも、全体を表示する（`ui/parts/viewport.ts` の `fitAcrossPresentation`。本人、2026-12-24「プレゼンモード開始時には全体表示にしてほしい」、2026-12-25「通常モードに戻る際も全体表示を実行してほしい」。最初は、終えるときにプレゼン中の倍率と位置を引き継いでいたが、マップがペーンからはみ出すので変えた）。ペーンは、出入りのあとで大きさが変わる（まわりを隠す、全画面にする。全画面は少し遅れる）ので、出入りから 1.5 秒（`SETTLE_MS`）は、大きさが変わるたびに合わせ直す。本人が動かしたら、合わせ直しをやめる。
- 今の倍率は、ヘッダーのボタンの列の左に出す（`obsidian/view.ts` の `showScale`。本人、2026-12-25「倍率をどこかに載せてほしい」。場所は AI が決めた: マップにも右下のメッセージにも重ならず、プレゼン中も同じ場所に残る）。倍率が変わった事は、`viewport.ts` の `applyTransform` が窓口 `MapHost.display.onScaleChange` で知らせる（表示の状態の保存の知らせは、少し待ってから届くので使わない）。
- プレゼン中は、ヘッダーの文字とボタンを大きくする（本人、2026-12-24「2周りくらい大きく」）。`styles.css` のプレゼンモードの節の 3 つの値（文字 20px、ボタンの絵 28px、高さ 56px。AI が決めた）。Obsidian のヘッダーのクラス（`.view-header` `.view-header-title` `.view-header-breadcrumb` `.view-actions .clickable-icon`）に頼っている。
- マウスの「戻る」「進む」のボタン（`button` が 3 と 4）は、`ui/parts/pointer.ts` の `down` の最初で、何もせずに返す。`pointerdown` のふつうの動きを止めると、あとに続くマウスの知らせが出なくなり、Obsidian の「戻る」「進む」が動かないため。プレゼン中だけは止める（ヘッダーの「戻る」「進む」を隠しているのと同じ理由）。

## エクスポート（`ui/export-image.ts` `ui/parts/exporter.ts` `obsidian/export-save.ts`）

- メニューを PNG と PDF の 2 項目に分けたのは、Obsidian の公開の API にサブメニューが無いため。
- `MindMap.exportImage`（`parts/exporter.ts`）が、ノードと見えている子孫だけを `html-to-image` で絵にする（`renderWorld`）。枝の外のノードと線は `filter` で除き、枝の先頭の線は下線だけにする（`exportTop`）。選択の色は外す（`exporting`）。
- 余白は 24px、解像度は 2 倍（上限は 1 辺 16000px、5000 万画素）。書体の埋め込みはしない（`skipFonts`）。読み出せない動画やキャンバス（ほかの出どころ）は除き、それでも失敗したらサムネイルを除いてもう一度。
- PDF は、同じ絵を 1 ページに置いた物を自前で書く（`buildPdf`。Flate、96px = 72pt）。
- 保存は `obsidian/export-save.ts`。設定 `exportTo` の「毎回選ぶ」（`ask`）を残したのは AI の案（本人の要望は「既定はノートと同じフォルダ」）。ダイアログは Electron の `remote.dialog.showSaveDialog`、最初の場所は `dialogPath`（保管庫の場所 `vaultBasePath` + ノートのフォルダ + 名前）。
- メッセージは Obsidian の `Notice` ではなく `MindMap.showMessage`（`.mind-sweeper-toasts`）。`Notice` は場所を選べないため。位置の「下の端から 44px」は、Obsidian のステータスバーが右下のペーンに重なるための決め打ち（高さは測っていない）。フェードの時間は `MESSAGE_FADE_MS` と `styles.css` を合わせる。経過の文は、終わったらその場で結果に変える（`MapMessage.set`。消して出し直すと、がたつく）。
- メッセージをフェードするかどうかは、プラグインの設定「アニメーション」（`options.animate`）で決め、OS の「動きを減らす」設定（`prefers-reduced-motion`）は見ない（本人、2026-12-24）。経緯: 本人の PC は Windows の「アニメーション効果」がオフで、最初は「フェードが動作していない」となった。OS の設定に従う形と、従わない形を行き来したあと、プラグインの設定で決める形に落ち着いた。
- 遅さ: クラウドの headless で、300 ノードで 7 秒、1000 ノードで 29 秒かかる（高速化の候補）。

## Obsidian とのつなぎ（`src/obsidian/`）

- 表示の切り替えの相手は、操作中のペーンがノートでなければ `getMostRecentLeaf()`（サイドバーを触ったあとでも働くように）。
- 折りたたみは `data.json` の `folds`、倍率・位置・選択は `views` に、ファイルごとに保存する。位置は画面の中央に見えているマップ上の点、選択はルートからの子の番号の並び（ノートの文字はデータに写さない）。変化は 0.4 秒待ってまとめて知らせる（`MapHost.store.onViewChange`。待つのは `ui/parts/viewport.ts`）。
- フロントマターは表示しない。Obsidian 標準の「プロパティビュー」がマップでも働く（本人が 2026-12-22 に確認）。

- 言語の設定（`language`）: プラグインの `t` は入れ替えず、呼ばれるたびに今の文言の表を引く。`t` を受け取った先を作り直さなくても、次に出す文言から言語が変わる。コマンドの名前、リボンのボタン、開いているマップのボタンは、作ったときの文言を持つので、Obsidian を読み込み直すまで前の言語のまま（コマンドの名前を変える公開の API が無く、開いているビューを作り直すと編集中の入力に触るため。設定の説明に書いてある）。

## 配る物（ライセンス、Lint、リリース）

- 使う人に届くのは `main.js` `manifest.json` `styles.css` だけなので、`esbuild.config.mjs` が、`LICENSE` と `THIRD-PARTY-NOTICES.md` の中身を `main.js` の先頭にコメントで入れる。GitHub Actions が、入っていることを確かめる。
- `THIRD-PARTY-NOTICES.md` に今入っているのは、html-to-image（MIT）と、Lucide の線画の形（ISC。一部は Feather から来ていて MIT）。開発にだけ使う物（esbuild、ESLint、Playwright など）と、`external` の物（`obsidian` `electron`）は、書かなくてよい。Lucide の線画を足すときは、形を写すだけなので、今の表示のままでよい。
- 著作権者と作者の名前は `ug-kitamura`（本人が選んだ、2026-12-24。本名にはしない）。
- Lint のルールは `eslint-plugin-obsidianmd` の推奨セットをそのまま使う（コミュニティの自動審査と同じ目。`eslint.config.mjs`）。自分でルールを足さない・切らない。
- わざと残した警告は 4 件（`--max-warnings 4`）: `isImeKey` の `keyCode`、`execInsert` `execDelete` の `execCommand`、設定画面の `getSettingDefinitions`（Obsidian 1.13 から）。公式の設定は、これらを行のコメントで切ることを許していない（`eslint-comments/no-restricted-disable`）ので、数で止めている。
- Lint に合わせた書き方: Electron と Node の API は `src/obsidian/desktop.ts` にまとめ、使う分だけ型を書く（`any` を通さない）。`Platform.isDesktopApp` で囲む（囲まない `require("fs")` は誤りになる）。後読みの正規表現（`(?<=…)` `(?<!…)`）は使わない（iOS 16.4 より前で動かない）。スタイルの決まった値は、`style` に直に入れず、クラスで付ける。要素の種類は `localName` で見分ける。
- TypeScript は 6（typescript-eslint が 7 に対応していない）。`manifest.json` の説明の書き方の確かめだけは、英語にするときまで外してある。
- 依存の脆弱性は、配る物に入る依存だけを見る（`npm run check:deps` = `npm audit --omit=dev`。GitHub Actions のテストとリリースで流す。本人が grill で「自動チェックを足す」を選んだ、2026-12-24）。開発にだけ使う依存は、使う人の PC では動かないので、失敗にしない。入れた時点で、開発用に中程度が 4 件あった（`eslint-plugin-obsidianmd` が使う `minimatch`。直すには公式の Lint を古い版に下げるしかないので、上流を待つ）。
- 依存の更新は Dependabot（`.github/dependabot.yml`）が週に 1 回、PR で知らせる。開発用は 1 つにまとめ、TypeScript と ESLint のメジャー更新は除く（公式の Lint が未対応。対応したら外す）。マージは本人で、自動ではマージしない。html-to-image の版が上がったら、`THIRD-PARTY-NOTICES.md` の版と著作権の表示を直す（直さないと `npm run check:licenses` が失敗する）。
- 同梱する依存のライセンスは、`npm run check:licenses`（`test/check-licenses.mjs`）が見る（本人が grill で「自動チェックを足す」を選んだ、2026-12-24）。配る物に入る依存（`package-lock.json` で開発用の印の無い物。間接の依存も）が、許したライセンス（MIT、ISC、BSD-2-Clause、BSD-3-Clause、0BSD、Apache-2.0）で、`THIRD-PARTY-NOTICES.md` に `## 名前 版` の見出しがあること。許す物を足すときは、本人に確かめる。見出しがあることだけを見るので、ライセンスの全文は、人が元のファイルから写す。写して入れた物（Lucide の線画の形）は、依存ではないので、この確かめにはかからない。足すときは、人が見る。
- ソースの構成の決まりは、`npm run check:structure`（`test/check-structure.mjs`）が見る（本人が grill で「向きと大きさを自動で守る」を選んだ、2026-12-24）。Lint のルールを足さない決まりなので、別のスクリプトにした。import の読み取りには、開発用に入っている TypeScript を使う（道具は足さない）。画面（DOM）を使わない層は、DOM の型を読み込まない型検査（`tsconfig.core.json`。`npm run build` が流す）で見る。
- プラグインのコードは、外へ通信しない（`fetch` `requestUrl` などを使わない）。`eval` と `new Function` も使わない。足すときは、本人に確かめる（README の「ファイルと通信の扱い」に書いてあることが変わる）。
- コミット前フックは入れていない。関所は GitHub Actions（本人に、1 つだけならそちらと答えた、2026-12-24）。
- リリースは、バージョンの番号だけのタグ（`0.2.0` の形。`manifest.json` の `version` と同じ）の push で `.github/workflows/release.yml` が作る。バージョンは手で上げる。
