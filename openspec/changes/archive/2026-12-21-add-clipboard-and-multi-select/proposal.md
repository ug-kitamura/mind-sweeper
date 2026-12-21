## Why

本人の 20 項目（2026-12-21）のうち、2 つ目の「コピーと複数選択」（項目 15、20）。枝をまとめて別の場所へ移す、ほかのノートやアプリへ持ち出す、という推敲の基本の操作が、今はドラッグか `Ctrl+矢印` で 1 つずつ動かすしかない。聞き取り（質問 7〜9）で決まった内容を実装する。1 つ目の「見た目と編集」は `refine-editing-and-appearance` で済んでいる。

## What Changes

- `Ctrl+C` で選んでいるノードを子ごとコピー、`Ctrl+X` でカット、`Ctrl+V` で選んでいるノードの子の末尾に貼り付ける
- クリップボードに入れる文字は Markdown。ファイルにある形のまま（見出しの `#` の数はそのまま、箇条書きは左の字下げだけ詰める）
- 貼り付けの結果は、ドラッグで相手の右半分に落としたときと同じ（子の末尾、種類は置き場所に合わせて自動で変わる）。ほかのアプリの文字も Markdown として読んで貼れる。記号の無い字下げだけの文字（FreeMind からのコピーなど）は、バレットの入れ子として読む
- 複数のノードを選べるようにする。`Shift+↑` `Shift+↓` で広げ、`Ctrl+クリック` で 1 つずつ足す・外す、`Shift+クリック` で間をまとめて選ぶ
- 複数選んだ状態でできるのは、コピー、カット、`Delete`、ドラッグ（どれも子ごと、1 回の「元に戻す」で戻る）。ほかのキーを押すと、最後に選んだ 1 つに戻る
- 編集中の `Ctrl+C` `Ctrl+X` `Ctrl+V` は、今までどおり入力欄の文字の操作

## Capabilities

### New Capabilities

なし。

### Modified Capabilities

- `keyboard-operations`: コピー・カット・貼り付け、複数のノードを選ぶキー、複数のノードの削除
- `pointer-operations`: `Ctrl+クリック` `Shift+クリック`、複数のノードのドラッグ
- `map-appearance`: 複数選んでいるときの背景色
- `markdown-node-mapping`: コピーした文字の形、貼り付けた文字の読み方と置き場所

## Impact

- `src/core/markdown.ts`: ノードの並びを Markdown にする `serializeNodes`、貼り付ける文字を読む `parseClipboard`、字下げだけの文字をバレットにする `outlineToMarkdown`
- `src/core/model.ts`・`src/core/ops.ts`: id を付け直した複製、ノードの並びを子の末尾に足す `pasteNodes`
- `src/core/canvas.ts`: 複数選択の状態、`copy` `cut` `paste` のイベント、`Shift+矢印`、`Ctrl+クリック` `Shift+クリック`、複数のノードの削除とドラッグ
- `src/view.ts`: `Shift+矢印` と `Esc` の登録
- `styles.css`: 複数選んでいるノードの背景色
- `test/`: 単体テストと操作テストを足す
- `AGENTS.md`・`README.md`: 決定済みの仕様とキーの表を直す
