## 1. 先に確かめる

- [x] 1.1 今の版を指の操作で確かめる（テストの土台、幅 390px、Chromium のタッチ）: タッチ、背景のなぞり、長押しは動く。つまんでも拡大しない
- [ ] 1.2 PC の Obsidian の `this.app.emulateMobile(true)` で今の版を開き、壊れる所とヘッダーの並びを書き出す（行っていない。実機の iPhone で確かめた。`docs/verification.md` の 30 番に残す）
- [x] 1.3 作者と決めた: タブレットのパネルは PC と同じ、スマホのパネルは使うときだけ開く（2026-12-27）
- [x] 1.4 実機を見てから作者と決める: ヘッダーのボタン（決まった、`design.md` の 9）。スマホで初めて開いたときの倍率とプレゼンの終わり方は、作者から直しの求めが無く、今のまま。`docs/backlog.md` に残す

## 2. ピンチと 2 本指の移動

- [x] 2.1 `src/ui/parts/viewport.ts`: `pinch` を足す（中点のまわりの拡大と、中点の動きの分の移動。上限と下限）
- [x] 2.2 `src/ui/ports.ts`: `ViewportPort` に `pinch`
- [x] 2.3 `src/ui/parts/pointer.ts`: 触れている指の表、つまみの状態、1 本目の操作の取り消し（長押し、ドラッグ、選択を戻す）、指が全部離れるまで待つ
- [x] 2.4 `test/e2e.cjs`: 指の操作のテスト（拡大、上限、2 本指の移動、1 本目がノードの上、つまみのあとの 1 本、プレゼン中）

## 3. スマホとタブレットの大きさ

- [x] 3.1 `src/ui/ports.ts`: `Device` と `MapHost.device`。`src/obsidian/view.ts` が `Platform.isPhone` と `Platform.isMobile` から決める。`test/harness.ts` の `?device=phone` / `?device=tablet` と `test/obsidian-mock.ts` で切り替えられるようにする
- [x] 3.2 `src/ui/stage.ts`: 根に `mind-sweeper-touch` のクラス
- [x] 3.3 `styles.css`: `mind-sweeper-touch` の下でパネルのボタン 44px、丸とチェックボックスの当たり判定 32px
- [x] 3.4 テスト: スマホでのボタンの大きさ、丸の近くを押す、PC では変わらない

## 4. スマホで初めて開いたとき

- [x] 4.1 `src/ui/parts/viewport.ts`: `phone` のとき `restoreOrFit` の下限を 100% に
- [x] 4.2 テスト: 入りきらないマップは 100% で根が左端の中央、「全体を表示」は全体

## 5. スマホのパネル

- [x] 5.1 `src/ui/palette.ts`、`src/ui/parts/tool-panel.ts`: `phone` のとき畳んで始める、設定に書かない、押したら畳む、外を押したら畳む
- [x] 5.2 テスト: 開いたとき、アイコンを選ぶ、外を押す、覚えている状態、タブレット

## 6. 文書

- [x] 6.1 `docs/design-notes.md`: 指の扱い（2 本目で取り消す理由、`pointerType` で分ける理由、当たり判定を 44px にしない理由）
- [x] 6.2 `docs/verification.md`: 実機（iPhone、iPad）で見る点（つまみの手ざわり、ヘッダー、プレゼン、ノッチとホームバー）
- [x] 6.3 `docs/backlog.md`: 「Tablets」の行を issue 38 に向ける

## 8. 実機で分かったこと（スワイプと白い画面）

- [x] 8.1 仕様の差分: `pointer-operations`（2 本指のスワイプ）、`obsidian-integration`（Obsidian のスワイプを切る）、`presentation`（ビューが入れ替わったときの復元）
- [x] 8.2 `src/ui/swipe.ts`: スワイプの見分け（関数 1 つ）と単体テスト
- [x] 8.3 `src/ui/ports.ts`、`src/ui/parts/pointer.ts`、`src/ui/parts/viewport.ts`: 2 本指を離したときに見分け、画面を戻して `MapHost.swipe` を呼ぶ。プレゼン中と PC では呼ばない
- [x] 8.4 `src/obsidian/view.ts`: `data-ignore-swipe`、右は Markdown の表示、左は右のサイドバー
- [x] 8.5 `src/obsidian/presentation.ts`: 目印を付けた要素を覚えて外す。プレゼン中はペイン全体に `data-ignore-swipe`
- [x] 8.6 テスト: 右と左のスワイプ、ゆっくり動かす、プレゼン中、PC、属性の有無、ビューを外してから閉じる
- [x] 8.7 `docs/design-notes.md`、`docs/verification.md`
- [x] 8.8 7.1〜7.3 をもう一度

## 9. 2 本指で払う操作をやめる（実機で試した結果）

- [x] 9.1 仕様の差分: `pointer-operations` から「Two-finger swipe」「What a two-finger swipe does」を外し、すばやい 2 本指の移動も移動と書く
- [x] 9.2 `src/ui/swipe.ts`、`MapHost.gestures`、`Viewport.restore`、`Pointer` の見分けを外す
- [x] 9.3 テスト: スワイプのテストを、すばやく動かしても移動になるテストに替える
- [x] 9.4 `docs/design-notes.md`、`docs/verification.md`
- [x] 9.5 7.1〜7.3 をもう一度

## 10. スマホのヘッダー（実機で試した結果）

- [x] 10.1 仕様の差分: `obsidian-integration`（スマホのヘッダーのボタン、スマホのメニュー）、`presentation`（スマホのプレゼン中のヘッダー）
- [x] 10.2 `src/obsidian/view.ts`: スマホでは検索・全体を表示・Markdown だけをヘッダーに足す。残りと「右のサイドバーを開く」を `onPaneMenu` に
- [x] 10.3 `src/obsidian/presentation.ts`、`styles.css`: スマホのプレゼン中は検索・⏸・全体を表示。⏸ のボタンはプレゼン中にだけ見せる
- [x] 10.4 `src/ui/i18n.ts`: 「右のサイドバーを開く」（英語と日本語）
- [x] 10.5 テスト: スマホとタブレットのヘッダー、メニューの項目と働き、プレゼン中と終了後
- [x] 10.6 `docs/design-notes.md`、`docs/verification.md`
- [x] 10.7 7.1〜7.3 をもう一度

## 11. 検索バーを狭いペインに収める（実機で試した結果）

- [x] 11.1 仕様の差分: `search`（狭いペインでの検索バー）
- [x] 11.2 `styles.css`: バーを左右 10px の間に収め、入力欄だけ縮める。スマホではバーの下にパネルを下げる
- [x] 11.3 テスト: スマホの幅と広い幅での大きさと位置、パネルの位置
- [x] 11.4 7.1〜7.3 をもう一度

## 12. 指で編集に入らない（実機で試した結果）

- [x] 12.1 仕様の差分: `pointer-operations`（指は編集しない）、`file-import`（スマホとタブレットではドラッグ&ドロップしない）
- [x] 12.2 `src/ui/parts/pointer.ts`: スマホとタブレットの指は、長押しで編集しない、選んだ葉をタップしても編集しない、ノードの上からなぞるとマップが動く、選ぶのは離したとき
- [x] 12.3 `src/ui/mind-map.ts`、`src/ui/parts/file-drop.ts`、`styles.css`: `dragstart` を止める、落とされた物を受け取らない、長押しの吹き出しを出さない
- [x] 12.4 テスト: タップ 2 回、長押し、ノードの上からなぞる、開閉、PC の指、スマホでのドロップと `dragstart`
- [x] 12.5 `docs/design-notes.md`、`docs/verification.md`
- [x] 12.6 7.1〜7.3 をもう一度

## 13. 速く払ったあと、速くつまんだあとの慣性（作者の求め）

- [x] 13.1 仕様の差分: `pointer-operations`（速く払ったあとの慣性、速くつまんだあとの慣性）
- [x] 13.2 `src/ui/momentum.ts`: 離す直前の速さを出す `Tracker` と、減り方の計算。単体テスト
- [x] 13.3 `src/ui/parts/viewport.ts`: `glide`、`stepPan` でコマ送り、ほかの操作で止める
- [x] 13.4 `src/ui/parts/pointer.ts`: 指の移動とピンチの速さを測り、離したときに `glide` を頼む
- [x] 13.5 テスト: 速く払う、ゆっくり動かす、止めてから離す、動いている間に触る、速いピンチ、上限、PC のマウス
- [x] 13.6 `docs/design-notes.md`、`docs/verification.md`
- [x] 13.7 7.1〜7.3 をもう一度

## 7. 確かめ

- [x] 7.1 `npm run lint`、`npm run build`、`npm run check:structure`、`npm run check:privacy`
- [x] 7.2 `npm run test:unit`、`npm run test:e2e`
- [x] 7.3 仕様の差分を英語にそろえ、`openspec validate add-touch-viewing --strict`
- [x] 7.4 `isDesktopOnly` を `false` にした試しのビルドを実機の iPhone で確かめる（2026-12-27、作者。見つかった点は 8〜13 で直し、作者が了承）
- [x] 7.5 iPad と `emulateMobile` での確かめは、この変更では行わず、`docs/verification.md` の 30 番に残す（`isDesktopOnly` を外す前に行う）
