## 1. 先に確かめる

- [x] 1.1 今の版を指の操作で確かめる（テストの土台、幅 390px、Chromium のタッチ）: タッチ、背景のなぞり、長押しは動く。つまんでも拡大しない
- [ ] 1.2 PC の Obsidian の `this.app.emulateMobile(true)` で今の版を開き、壊れる所とヘッダーの並びを書き出す
- [ ] 1.3 作者と決める: ヘッダーのボタン、タブレットのパネル、スマホで初めて開いたときの倍率（`design.md` の Open Questions）

## 2. ピンチと 2 本指の移動

- [ ] 2.1 `src/ui/parts/viewport.ts`: `pinch` を足す（中点のまわりの拡大と、中点の動きの分の移動。上限と下限）
- [ ] 2.2 `src/ui/ports.ts`: `ViewportPort` に `pinch`
- [ ] 2.3 `src/ui/parts/pointer.ts`: 触れている指の表、つまみの状態、1 本目の操作の取り消し（長押し、ドラッグ、選択を戻す）、指が全部離れるまで待つ
- [ ] 2.4 `test/e2e.cjs`: 指の操作のテスト（拡大、上限、2 本指の移動、1 本目がノードの上、つまみのあとの 1 本、プレゼン中）

## 3. スマホとタブレットの大きさ

- [ ] 3.1 `src/ui/ports.ts`: `MapOptions` に `touch` と `phone`。`src/obsidian/view.ts` が `Platform.isMobile` と `Platform.isPhone` を渡す。`test/harness.ts` と `test/obsidian-mock.ts` で切り替えられるようにする
- [ ] 3.2 `src/ui/stage.ts` か `mind-map.ts`: 根に `mind-sweeper-touch` のクラス
- [ ] 3.3 `styles.css`: `mind-sweeper-touch` の下でパネルのボタン 44px、丸とチェックボックスの当たり判定 32px
- [ ] 3.4 テスト: スマホでのボタンの大きさ、丸の近くを押す、PC では変わらない

## 4. スマホで初めて開いたとき

- [ ] 4.1 `src/ui/parts/viewport.ts`: `phone` のとき `restoreOrFit` の下限を 100% に
- [ ] 4.2 テスト: 入りきらないマップは 100% で根が左端の中央、「全体を表示」は全体

## 5. スマホのパネル

- [ ] 5.1 `src/ui/palette.ts`、`src/ui/parts/tool-panel.ts`: `phone` のとき畳んで始める、設定に書かない、押したら畳む、外を押したら畳む
- [ ] 5.2 テスト: 開いたとき、アイコンを選ぶ、外を押す、覚えている状態、タブレット

## 6. 文書

- [ ] 6.1 `docs/design-notes.md`: 指の扱い（2 本目で取り消す理由、`pointerType` で分ける理由、当たり判定を 44px にしない理由）
- [ ] 6.2 `docs/verification.md`: 実機（iPhone、iPad）で見る点（つまみの手ざわり、ヘッダー、プレゼン、ノッチとホームバー）
- [ ] 6.3 `docs/backlog.md`: 「Tablets」の行を issue 38 に向ける

## 7. 確かめ

- [ ] 7.1 `npm run lint`、`npm run build`、`npm run check:structure`、`npm run check:privacy`
- [ ] 7.2 `npm run test:unit`、`npm run test:e2e`
- [ ] 7.3 仕様の差分を英語にそろえ、`openspec validate add-touch-viewing --strict`
- [ ] 7.4 `isDesktopOnly` を `false` にした試しのビルドを実機（iPhone と iPad）で確かめる
