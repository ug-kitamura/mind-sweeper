## 1. 仕様

- [x] 1.1 提案、設計、仕様の差分（`pointer-operations`）を書く
- [x] 1.2 作者の返事（ボタンは 4 つか、鉛筆だけか）を設計に写す

## 2. 編集のボタン

- [x] 2.1 `src/ui/icon-svg.ts`: 編集、子、兄弟、削除の絵
- [x] 2.2 `src/ui/parts/edit-buttons.ts`: 4 つのボタン、薄い色、入力中の印。`InputPort.commit`（Enter と同じ確定）
- [x] 2.3 `src/ui/mind-map.ts`: 組み立て、選択・木・入力の変化で `update`
- [x] 2.4 `styles.css`: 左下の並び、プレゼン中は隠す
- [x] 2.5 `src/ui/parts/inline-editor.ts`: スマホとタブレットでは、複数行の入力欄の Enter を改行にする

## 3. 画面のキーボード

- [x] 3.1 `src/ui/parts/viewport.ts`: 見える範囲に `visualViewport` を使う
- [x] 3.2 `src/ui/parts/layout-runner.ts`: 入力中に `visualViewport` が変わったら、編集中のノードを見える範囲へ

## 3b. 実機で分かった 2 点（2026-12-27 20:14）

- [x] 3b.1 仕様の差分と設計に書き足す（下のバーの上に出す、指の長押しではメニューを出さない）
- [x] 3b.2 `src/obsidian/bottom-inset.ts`、`src/obsidian/view.ts`、`styles.css`: Obsidian の下のバーが覆う分だけ、左下のボタンとメッセージを上げる
- [x] 3b.3 `src/ui/parts/pointer.ts`: スマホとタブレットの指から来た `contextmenu` を止める
- [x] 3b.4 テスト: バーがある・隠れた・無い、指の長押し（ノード、背景）、タブレットのマウス

## 3c. 作者の判断でボタンを 3 つに（2026-12-27 20:23）

- [x] 3c.1 仕様の差分、提案、設計を直す（編集のボタンは 1 つ、長押しは指の下の物のメニュー）
- [x] 3c.2 `src/ui/parts/edit-buttons.ts`、`src/ui/icon-svg.ts`、`styles.css`: 鉛筆だけにして、元に戻す・やり直すと隙間なしでつなぐ
- [x] 3c.3 `src/ui/parts/pointer.ts`: 指から来た `contextmenu` は、その場所の右クリックとして扱う。開いたあとに離しても何もしない
- [x] 3c.4 テストを直す

## 3d. 端末のずれのレビューから（作者が 3 つとも OK、2026-12-27 20:36〜20:38）

- [x] 3d.1 仕様の差分: ペインのメニューの並び（`obsidian-integration`）、スマホとタブレットではエクスポートを出さない（`export`）、ペンは指と同じ（`pointer-operations`）
- [x] 3d.2 `src/obsidian/view.ts`: ペインのメニューをヘッダーの順に（元に戻す、やり直す、プレゼン、すべて展開、すべて折りたたむ、Markdown、ヘルプ、右サイドバー）
- [x] 3d.3 `src/obsidian/menus.ts`: スマホとタブレットではノードのメニューにエクスポートを出さない
- [x] 3d.4 `src/ui/parts/pointer.ts`: スマホとタブレットではペンも指と同じ決まり
- [x] 3d.5 テストと文書
- 背景のメニューの並び（検索、プレゼン、すべて展開、すべて折りたたむ、全体表示、Markdown）は `add-undo-redo-menus`（PR 48）の持ち物。そのスレッドに頼んだ

## 3e. 長押しして動かす（作者の案 19:55、提案 2・3 に賛成 20:04、メニューとの分け方 20:25）

- [x] 3e.1 仕様の差分: 長押しで持ち上げる、動かさずに離すとメニュー、動かすと移動、落とせない所では札が戻る、端でゆっくり流れる
- [x] 3e.2 `src/ui/fingers.ts`: 指とペンの表、ピンチ、メニューの出どころを `pointer.ts` から分ける（500 行の決まり）
- [x] 3e.3 `src/ui/touch-drag.ts`、`src/ui/parts/pointer.ts`、`styles.css`: 持ち上げ、札は指の上、端での流れ、札の戻り、離したときのメニュー、あとに続くクリックを止める
- [x] 3e.4 テスト: 単体（端の速さ）、操作（持ち上げとメニュー、根、背景、落とす 2 通り、落とせない所、早く動かす、2 本目の指、端の流れ）

## 3f. iPad の実機から（2026-12-27 21:58）

- [x] 3f.1 `styles.css`: Obsidian がタブレットのボタンに付ける余白で、マップのボタンの絵がつぶれる不具合を直す。テストの代用品にも Obsidian の決まりを入れる
- [x] 3f.2 仕様と設計: 運んでいる間、行き先を札に書く、落とす先を枠で囲む、札を近づける
- [x] 3f.3 `src/ui/parts/pointer.ts`、`src/ui/i18n.ts`、`src/ui/touch-drag.ts`、`styles.css`
- [x] 3f.4 テストと文書

## 3h. 札が落とす先を決める（作者の案、2026-12-27 22:32。3f.2〜3f.4 の文字と枠はやめた）

- [x] 3h.1 仕様と設計: 札は指の 20px 上・24px 左、札の枠が重なったノードが落とす先、印は PC と同じ、滑っただけの指では動かさない
- [x] 3h.2 `src/ui/touch-drag.ts`（`labelHit`）、`src/ui/parts/pointer.ts`、`src/ui/i18n.ts`（行き先の文字を消す）、`styles.css`
- [x] 3h.3 テストと文書

## 3i. 札の距離と大きさ（作者が実機で、2026-12-27 22:55）

- [x] 3i.1 仕様と設計: 札は指の 12px 上、マップの倍率に合わせた大きさ、画面の上で幅 180px まで
- [x] 3i.2 `src/ui/touch-drag.ts`、`src/ui/parts/pointer.ts`、`styles.css`
- [x] 3i.3 テストと文書

## 3g. プレゼン中のヘッダー（作者、2026-12-27 22:04）

- [x] 3g.1 仕様の差分（`presentation`）: スマホとタブレットでは、プレゼン中もヘッダーの大きさを変えない
- [x] 3g.2 `src/obsidian/view.ts`（`mind-sweeper-mobile` の印）、`styles.css`
- [x] 3g.3 テスト

## 4. テストと文書

- [x] 4.1 テスト: スマホの 4 つのボタン、薄い色、入力中、プレゼン中、PC には無い、複数行の Enter、キーボードの分
- [x] 4.2 `docs/design-notes.md`、`docs/verification.md`
- [x] 4.3 `npm run lint`、`npm run build`、`npm run check:structure`、`npm run check:privacy`、単体、操作のテスト、`openspec validate add-touch-editing --strict`
- [x] 4.4 試しのビルドを実機の iPhone と iPad で確かめる（作者、2026-12-27: 3 つのボタン、長押しのメニュー、長押しして動かす、札の距離と大きさ、iPad のボタンの絵、プレゼン中のヘッダー。23:12「いい感じです。マージしても良いです」。画面のキーボード、日本語入力、Apple Pencil はまだで、`docs/verification.md` の 33 番と `docs/backlog.md` に残した）
