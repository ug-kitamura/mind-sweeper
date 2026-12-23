## Context

- Obsidian のコミュニティの審査は、提出のときも更新のたびにも、自動でコードを見る。公式が、手元で同じ確かめをするための ESLint プラグインを出している。
- `eslint-plugin-obsidianmd` 0.6 は、ESLint 9、typescript-eslint 8、TypeScript 6 までが要る。リポジトリは TypeScript 7。
- ビルドは `tsc --noEmit` と esbuild。

## Decisions

- **ルールは、公式の推奨セットをそのまま使う。** 自分で選んだルールを足さない。審査と同じ目で見るのが目的。
- **誤りは 0 にする。警告は、わざと残す 4 件を上限にする**（`eslint . --max-warnings 4`）。警告を数えずに残すと、新しい警告に気づけない。
- **わざと残す警告は 4 件。** 公式の設定は、非推奨の API と設定画面のルールを、行のコメント（`eslint-disable`）で切ることを許していない（`eslint-comments/no-restricted-disable`）。設定ファイルでルールごと切ると、ほかの所で新しく使ったときに気づけない。そこで、使う所を 1 か所ずつにまとめて、警告のまま残し、理由をその行のコメントに書く。
  - `keyCode === 229`（`isImeKey`）: 日本語入力の変換中かどうかを見分ける。`isComposing` だけでは、変換を確定する `Enter` を取りこぼす環境がある。
  - `document.execCommand("insertText")` と `("delete")`（`execInsert` `execDelete`）: 入力欄の書き換えを、入力欄の「元に戻す」に残す。代わりの API が無い。
  - 設定画面の `getSettingDefinitions`: Obsidian 1.13 からの API。それより前でも設定を出せるよう、今の書き方のままにする。
- **ファイル名に使えない制御文字は、正規表現ではなく、文字の番号で見る**（制御文字を書いた正規表現は、誤り）。
- **`manifest.json` の説明の書き方（英語の句点で終わる、など）は、英語にするときまで見ない**（本人: 英語化は最後）。`manifest.json` にはコメントを書けないので、設定ファイルで、その確かめだけを外す。
- **`innerHTML` はやめる。** 線画（自前の SVG の文字）は、DOM の API で組み立てる（`DOMParser` で SVG として読み、要素を写す）。外から来た文字は、もともと `innerHTML` に入れていない。
- **Electron と Node の API は、型を書いて使う。** `window.require` で取る `electron` `fs` に、使う分だけの型（インターフェース）を書く。`any` を通さない。
- **後読みの正規表現はやめる**（iOS 16.4 より前で動かない）。同じ結果になる書き方にし、単体テストで確かめる。
- **スタイルの直書きは、クラスの付け外しにする。**
- **要素の種類は、名前（`localName`）で見分ける。** 公式は Obsidian の `instanceOf` を勧めるが、`core` は Obsidian に頼らない。
- **動きは変えない。** 既存の単体テストと操作テストが、そのまま通ることで確かめる。
- **Lint を流す所は GitHub Actions**（PR、main への push、リリースのタグ）。コミット前フックは入れない。フックは飛ばせて、用意した PC でしか動かない。このリポジトリのコミットは、ほとんどがクラウドの作業場からで、フックは毎回入れ直しになる。
- **TypeScript は 6 に下げる。** 7 でしか通らない書き方は使っていない。

## Risks / Trade-offs

- 推奨セットは、プラグインの版が上がるとルールが増える。上げたときに、新しい誤りが出ることがある（`package-lock.json` で版を止めているので、勝手には上がらない）。
- `minAppVersion` を上げると、1.5.7 より前の Obsidian には入らなくなる。
