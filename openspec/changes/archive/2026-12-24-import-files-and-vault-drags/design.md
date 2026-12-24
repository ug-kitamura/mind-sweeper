## Context

- 今の取り込みは `canvas.ts` の `addMediaFiles`（ノードを足す）と `insertMediaFiles`（編集中）で、コピーは外側（`CanvasHost.importMedia` → `view.ts` の `copyIntoVault`）。ファイルは `mediaFiles` で画像と動画だけに絞っている
- ドラッグの受け取りは、`dataTransfer.types` に `Files` があるときだけ。Obsidian のファイルの一覧からのドラッグは、ブラウザのファイルを運ばないので、今は受け取れない（`docs/backlog.md` の候補だった）
- PC のエクスプローラーから運んだファイルが保管庫の中にあるときは、コピーしない（`vaultFileOf`。Electron が教える元の場所で見分ける）。これは今もある

## Goals / Non-Goals

**Goals:**

- ふつうのファイルを、リンクのノードとして持ち込める
- Obsidian のファイルの一覧から運んだファイルを、コピーせずに置ける
- 画像と動画の今の動き（コピー先、名前、足す場所、元に戻す）は変えない

**Non-Goals:**

- コピー先を設定にする（今までどおり、ノートと同じフォルダ）
- 右下のメッセージを取り込みに使う（本人から「提案して」とあった。決まってから別の変更で）
- フォルダの取り込み
- PDF や音声を、リンクではなく埋め込みで見せること

## Decisions

### 画像と動画は埋め込み、ほかはリンク

見分けは今までどおり拡張子（`mediaKind`）。画像・gif・動画は `![[名前]]`、ほかは `[[名前]]`。書き方（`[[ ]]` か Markdown のリンク）は、Obsidian の設定に従う（`fileManager.generateMarkdownLink`。今の埋め込みと同じ）。ノートは `[[検討メモ]]`、ほかのファイルは `[[資料.pdf]]` のように拡張子つきになる（Obsidian の決まり）。

`generateMarkdownLink` は、ノート以外に `!` を付けて返すので、リンクにする物は先頭の `!` を除く。埋め込みにする物は、無ければ付ける。

### Obsidian の中のドラッグは `app.dragManager` から読む

Obsidian のファイルの一覧からのドラッグは、運んでいる物を `app.dragManager.draggable`（`type` が `file` `files` `link` `folder`、`file` `files` `linktext` `sourcePath`）に持つ。公開の API ではないが、ほかのプラグイン（Kanban など）も同じ所を読んでいる。1.16.1 からは `getDraggable(event)` があるので、あればそちらを使う。

- 型は付いていないので、`unknown` から 1 つずつ確かめて読む（`instanceof TFile`）。無ければ `null`（何もしない）
- `file` はそのファイル、`files` はその中のファイル（フォルダは除く）、`link` はリンク先のファイル（見つかるときだけ）。`folder` は受け取らない
- 読むのは外側（`view.ts`）。本体には `CanvasHost.draggedLinks(event)` で、ノードに書く文字の並び（無ければ `null`）だけを渡す（`core` は `obsidian` を import しない）

代わりの案: `dataTransfer` の `obsidian://` の URL を読む。`dragover` の間は中身を読めないので、落とす先の色を変えられず、ほかの文字のドラッグと見分けられない。採らない。

### ドラッグ中のイベントの止め方

- `dragover`: `preventDefault` だけ（落とせるようにする）。伝わりは止めない（Obsidian が運んでいる物の表示を続けられるように。Kanban と同じ）
- `drop`: `preventDefault` と `stopPropagation`（外のファイルと同じ。Obsidian にファイルを開かせない）
- Obsidian の中のドラッグでは、`dropEffect` を決めない（運ぶ側の `effectAllowed` が分からず、合わないと落とせなくなる）。外のファイルは今までどおり `copy`

実物でしか分からないので、`docs/verification.md` に確かめる点を足す。

### 外のファイルと保管庫のファイルの見分け

- Obsidian の中のドラッグ（`draggedLinks` が 1 つ以上返す）→ 保管庫のファイル。コピーしない
- `Files` のあるドラッグと貼り付け → `importFiles`。その中で、元の場所が保管庫の中と分かる物（`vaultFileOf`）はコピーしない。今までと同じ道で、相手を全ファイルに広げるだけ
- 両方あるときは、Obsidian の中のドラッグを先に見る

### フォルダは除く

ドロップと貼り付けの項目のうち、フォルダ（`webkitGetAsEntry().isDirectory`）は除く。フォルダは中身を読めず、今のままだと「取り込めませんでした」の通知になるため。

### 名前の付け替え

`importMedia` → `importFiles`、`addMediaFiles` → `addFiles`、`insertMediaFiles` → `insertFiles`、`mediaFiles` → `carriedFiles`。画像と動画だけの話ではなくなったので、名前を実態に合わせる。

### 仕様の置き場所

取り込みの 2 つの要件（`外のファイルを取り込む` `取り込みを元に戻す`）は、`media`（画像と動画のサムネイルとモーダル）から、新しい `file-import` に移す。要件は、相手・名前・保管庫のファイル・足す場所・編集中・元に戻す、に分けて書く。

## Risks / Trade-offs

- `app.dragManager` は公開されていない → 無い・形が違うときは `null` を返して何もしない。例外も握る。Obsidian の版が上がって読めなくなっても、マップは壊れず、ファイルの一覧からのドラッグが効かなくなるだけ
- 大きなファイル（数百 MB）をコピーすると、メモリに全部読む → 今の画像と動画と同じ作り。ふつうのファイルでも同じ。困ったら別の変更で
- ふつうのファイルを落とすと、今までは何も起きなかったのが、コピーされるようになる → 本人の要望どおり。「元に戻す」でもファイルは残る（今までと同じ決まり）
- クリップボードに、文字とファイルの両方があるときはファイルを使う（今までどおり）。相手が全ファイルになっても、ブラウザがファイルとして渡すのは、コピーしたファイルと画像だけなので、ふつうの文字の貼り付けには響かない
