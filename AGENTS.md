# Mind Sweeper（Obsidian プラグイン）

Markdown ノートを、見出し・箇条書き・文をノードとする左から右のマインドマップとして表示・編集する Obsidian プラグイン。
マップ上の編集は `.md` にそのまま書き戻す。使い方は `README.md`、仕様の正本は `openspec/specs/` を参照。

## 決定済みの仕様（変えるときは必ず確認する）

- ノードになるのは、ATX 見出し（`#`〜`######`）、箇条書きの項目、番号つきの項目、文（1 行 1 ノード）、コードブロック・引用・表（まとめて 1 ノード）。「本文」という別枠は無い。
- ルートは仮想ノードで、中身はファイル名。ルートの編集はファイル名の変更になる（`F2` でだけ入る）。
- ノートを開いただけではファイルを変えない。無変更で読み書きしたテキストは元と完全に一致し、変更していないノードは元の行をそのまま出力する（Git の差分を最小にするため）。字下げの幅と記号（`*` など）も保つ。
- 配置は左から右の 1 方向だけ。色分けはしない。箱を描かず下線で見せる（FreeMind 寄せ）。
- 新しいノードの種類は隣に合わせる（兄弟は元のノードと同じ、子は末尾の子と同じ、無ければバレット）。
- 置き場所と合わない種類は拒否せず自動で変換する（`normalizeKinds`）。見出しの下は「見出し以外が先、見出しが後」。見出し以外の下の見出しと 7 段目以降の見出しはバレット。文は子を持てない（バレットになる）。コード・引用・表は子を持てず、見出しより後ろにも置けない（その操作だけは行わずに通知する）。
- 番号つきの項目は、変更のあった並びだけ振り直す。
- 飛び階層（`#` の直下の `###` など）は `MapNode.skip` として保持し、動かさない限り正規化しない。
- 木を変える操作のあとは必ず `ops.settle`（書き出して読み直し、id を引き継ぐ）を通す。マップとファイルの読み方が食い違わないようにするため。
- 折りたたみ状態は `.md` に書かず、プラグインの `data.json` にファイルごとに保存する。
- 入力中の新規ノード（draft）は、確定するまでファイルに書き出さない。空のまま確定したら無かったことにする。
- 日本語入力の変換確定の Enter（`isComposing` / keyCode 229）では確定しない。選んだまま日本語入力で打ち始めたら、空の入力欄で編集に入る（keydown の既定の動作は止めない）。
- キーとマウスの割り当ては `openspec/specs/keyboard-operations` と `pointer-operations` のとおり。クリックは「選ぶ / 選択中なら開閉」、ダブルクリックでは編集しない、`Delete` は削除、`Backspace` は中身を消して編集。

## 構成

- `src/core/` — Obsidian に依存しないマップ本体。ここでは `obsidian` を import しない（ブラウザ単体でテストするため）。
  - `model.ts` ツリーの型、種類の決まり（`normalizeKinds`、`adaptKind`、`renumberAround`）
  - `markdown.ts` 行単位の解析と書き戻し。ノードごとに元の行（`RawInfo`）を持つ
  - `ops.ts` 追加・削除・移動・種類の切り替えと `settle`
  - `layout.ts` 右側だけのレイアウト
  - `canvas.ts` 描画・キーボード・マウス・Undo/Redo・入力欄。外側とは `CanvasHost` 経由でやり取りする
- `src/view.ts` — `TextFileView` を継承したビュー。`CanvasHost` の実装（アイコンは `setIcon`）、メニュー、キーのスコープ登録
- `src/main.ts` — プラグイン本体（ビュー登録、コマンド、表示の切り替え、折りたたみ状態の保存）
- `src/settings.ts` / `src/i18n.ts` — 設定画面、日本語・英語の文言
- `styles.css` — 色や文字サイズは Obsidian のテーマ変数を使う
- `openspec/` — 仕様（`specs/`）と変更の記録（`changes/archive/`）

## コマンド

```sh
npm install
npm run build      # 型チェック + main.js の出力
npm run dev        # 監視ビルド
npm run test:unit  # markdown.ts / model.ts のテスト（ランダムテストを含む）
npm run test:e2e   # ブラウザでの操作テスト。初回だけ npx playwright install chromium が必要
```

変更したら `npm run build` と両方のテストを通すこと。`core` の挙動を変えたらテストも追加する。
プルリクエストでは GitHub Actions（`.github/workflows/test.yml`）が同じ 3 つを実行する。
実際のノートでの確認: `npx esbuild test/roundtrip-files.ts --bundle --platform=node --outfile=test/.out/roundtrip-files.cjs && node test/.out/roundtrip-files.cjs <保管庫のフォルダ>` で、全ファイルが無変更で完全一致するかを見られる。

## 検証の状況

- 単体テスト（ランダムテストを含む）と、Obsidian API の代用品（`test/obsidian-mock.ts`）を使ったブラウザ上の操作テストは通っている。
- Lain と ai-driven-school-pro の実際のノート 231 ファイルで、無変更の読み書きが完全一致することを確かめた（2026-12-21）。
- **FreeMind 寄せに作り直したあとの版は、Obsidian 本体の上ではまだ動かしていない。** `view.ts` と `main.ts` は型チェックのみ。

実機で最初に確かめること:

1. Markdown とマップの切り替え（`setViewState`）と、再起動後にマップ表示が復元されること
2. 編集が約 2 秒後に保存され、分割表示した Markdown 側に反映されること。逆方向も
3. タブを閉じる・別ファイルに切り替えるときに、直前の編集が保存されること
4. F2・Alt+↑↓・Ctrl+矢印が Obsidian の既定のキーに取られず、ノードの操作になること（`Scope` への登録が効いているか）
5. ラベルのアイコン（`setIcon` の `heading-1`〜`heading-6`、`dot`、`pilcrow`、`code`、`quote`、`table`）が出ること。出ないアイコンは文字のラベルに代わる
6. コード・引用・表の `MarkdownRenderer.render` の見た目、リンク、埋め込み画像
7. 日本語入力: 選んだまま打ち始めたときに最初の 1 文字が欠けないこと、変換確定の Enter で確定しないこと。ポップアウトウィンドウでの動作

## 改善の候補（`openspec/changes/archive/2026-12-20-add-freemind-style-editing/design.md` の「後続の変更」に、聞き取りで決まった内容がある）

- 2 段目: 切り取り・コピー・貼り付け（Markdown 形式。字下げテキストの貼り付けは Markdown にして取り込む）、複数選択
- 3 段目: ノードのアイコン（行頭の絵文字）、チェックボックス、太字・イタリック・インラインコード・濃い赤、リンク、画像のサムネイル、前回マップで開いたノートはマップで開く
- 4 段目: 検索、PNG・PDF への書き出し（マップ全体とブランチ）
- タッチ操作（ピンチでの拡大縮小、長押しでのドラッグ）
- HTML コメントと `%%` コメント内の `# ` 行を見出しとして扱わない
