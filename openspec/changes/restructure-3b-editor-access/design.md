# Design

全体の設計は `openspec/changes/archive/2026-12-27-restructure-input-and-devices/design.md`（Decisions 6、12 の 6）。前半は `openspec/changes/archive/2026-12-27-restructure-3-commands/`。ここには、前半が入った main（2026-12-28）と突き合わせて決めた、後半の細目だけを書く。

## 今の場所（数え直し）

`ui` の中で、まとめ役（`mind-map.ts`）とコマンド係（`parts/commands.ts`）のほかから `editor` を書き換えている所:

| 呼び出し | 場所 |
| --- | --- |
| `select`（ピンチの前の選択に戻す） | `fingers.ts` |
| `pickRange` `togglePick` `moveAll` | `parts/pointer.ts` |
| `clearPicked` | `parts/keyboard.ts` `parts/file-drop.ts`、ほかにあれば全部 |
| `remove`（切り取りの出来事） | `parts/clipboard.ts` |
| `settleInput` | `parts/pointer.ts` 4 か所、`parts/search-controller.ts` 2 か所、`parts/exporter.ts` `parts/node-media.ts` |
| `beginInput` `endInput` `finishLine` `finishBlock` `prepareEdit` | `parts/inline-editor.ts` |

数は、始めるときに `src/ui/` を検索して確かめる（上は 2026-12-28 の検索）。読み取り（`node` `selected` `selection` `readOnly` `canUndo` など）は、どの部品にもある。

## Decisions

### 1. 読み取り専用の型

- `src/editor/` に、型 `EditorReader` を足す: `Editor` の、状態を変えない物だけ（選択、ノード、根、プレゼン中か、元に戻せるか、複数選択、畳んだ道など。`copy` は、あとの貼り付けのために写したノードを覚えるので、読み取りには入れない）。`Editor` は `EditorReader` を満たす（`implements`）。どれが読み取りかは、`Editor` の中身を読んで決める（状態を変えず、知らせも出さない物だけ）。
- 土台（`Stage`）が部品に見せる `editor` を、`EditorReader` にする。部品が書き換えを呼ぶと、型検査（`npm run build`）で落ちる。
- 入力の窓口の型 `InputSession`: `beginInput` `endInput` `finishLine` `finishBlock` `prepareEdit` だけ。入力欄の部品（`parts/inline-editor.ts`）だけが、作るときに受け取る。入力欄が入力の持ち主なので、ここはコマンド係を通さない。

### 2. 書ける `Editor` を持つのは、まとめ役とコマンド係

- まとめ役は今のまま（ノートの読み込み、設定、プレゼンの切り替え、根の名前、閉じるとき）。コマンド係は、作るときに書ける `Editor` を受け取る（土台からは読み取りだけが見える）。
- ほかの部品の書き換えは、コマンド係の名前の付いた入口に置き換える。入口の中身は、今その場所でしている事と同じ呼び出しを、同じ順で行う:
  - `fingers.ts` の `select(before)`: 選択を戻す入口。
  - `pointer.ts` の `pickRange` `togglePick` `moveAll`: それぞれの入口。`moveAll` のあとに `pointer.ts` がしている事（表示、更新、知らせ）が、いつも同じ並びなら、入口の中へ移す。場面で違うなら、`pointer.ts` に残す（動きを変えない方を取る）。
  - `clearPicked`: 複数選択を片付ける入口。キーの部品の `KEEP_PICKED` と、片付ける順は、今のまま（メニューから実行したときは片付けない、という今の違いを保つ）。
  - `clipboard.ts` の `remove(nodes)`: 今と同じ引数（切り取りの出来事は、`remove` を理由 `delete` のまま呼んでいる。変えない）と、今と同じあとの表示。
  - `settleInput(理由)`: 入力中の欄を片付ける入口（理由の文字はそのまま渡す）。
- 全体の設計の「片付け、書き換え、見える所へ寄せる、画面の更新を、`run` の中の 1 か所で順に行う」は、順番が今と同じになる所だけで行う。順番や回数が変わるまとめ方はしない（元に戻す記録、知らせの回数、表示の動きが変わるため）。「1 か所」は、コマンド係というファイルのこと、と読む。
- 引数のある操作（パネルのアイコン `toggleNodeIcon(id)`、印 `toggleFormat(mark)`、種類の切り替えがあればそれも）: コマンドの表には足さない。表の名前は、入口（キー、メニュー、ボタン、Obsidian のコマンド）に並べる物で、パネルは自分の並び（アイコンの一覧）を持つ。パネルは、今と同じく、コマンド係の関数を呼ぶ（書き換えはコマンド係の中、という決まりは守られる）。

### 3. 構成の確かめ（`test/check-structure.mjs`）

- `ui` の中で、書ける `Editor`（`src/editor/editor.ts` の `Editor` という名前）を import できるのは、`src/ui/mind-map.ts` と `src/ui/parts/commands.ts` だけ。`InputSession` を import できるのは、`src/ui/mind-map.ts` と `src/ui/parts/inline-editor.ts` だけ。ほかの `ui` のファイルは `EditorReader` を読む。
- わざと破ると失敗することを確かめる（ポインターの部品に `Editor` を import する）。型の方も確かめる（ポインターの部品に `this.stage.editor.select(...)` を書くと、ビルドが落ちる）。確かめたあと、戻す。

### 4. 確かめ

- 単体テストの土台や操作のテストが `stage.editor` や `canvas.parts.…` を通して書き換えを呼んでいれば、呼べるままにする（手順は変えない。型は `test/` の側で合わせる）。
- 前半と同じく、今のコードと新しいコードを並べて流す一時の道具で、キー、メニュー、ボタン、ポインターの主な操作（クリック、Shift とCtrl のクリック、ドラッグで運ぶ、複数を運ぶ、ピンチ、貼り付け、切り取り、検索、エクスポート、ファイルを落とす）の結果（Markdown、選択、複数選択、元に戻せるか、元に戻したあとの Markdown）が同じことを確かめる。道具は残さない。

## Risks

- `settleInput` を呼ぶ時と理由が変わると、元に戻す記録の切れ目が変わる。入口は、理由の文字をそのまま渡すだけにする。
- `moveAll` のあとの始末をまとめるとき、場面ごとの違いを消してしまう。違いがあれば、まとめない。
