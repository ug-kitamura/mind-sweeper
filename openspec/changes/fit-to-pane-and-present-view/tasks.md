## 1. 全体を表示

- [x] 1.1 `ui/parts/viewport.ts`: 合わせる倍率の上限を引数にする。ボタンとコマンドは 20%〜250%、初めて開くノートは 50%〜100% のまま
- [x] 1.2 操作テスト: 小さなマップが拡大される、250% で止まる、初めて開くノートは 100% まで

## 2. ペーンの大きさが変わったとき

- [x] 2.1 `ui/parts/viewport.ts` の `resized`、`ui/parts/layout-runner.ts` から呼ぶ。中央を保つ
- [x] 2.2 操作テスト: ペーンを広げても縮めても、中央のノードが中央にある。倍率は同じ

## 3. プレゼンの出入り

- [x] 3.1 `Viewport.beginPresentation`、`ui/mind-map.ts` の `setPresenting` から呼ぶ
- [x] 3.2 入ったあと 1.5 秒は、大きさが変わるたびに合わせ直す。本人が動かしたらやめる
- [x] 3.3 終えるときは、倍率と位置に手を入れない（中央は、ペーンの大きさの変化の決まりで保たれる）
- [x] 3.4 操作テスト: 入ると全体、終えても同じ倍率で同じ所が中央

## 4. 確かめと文書

- [x] 4.1 `npm run lint` `npm run build` `npm run check:structure` `npm run test:unit` `npm run test:e2e`
- [x] 4.2 `README.md`、`docs/design-notes.md`、`docs/backlog.md`（入れた 3 件を消す）
- [x] 4.3 本人のカードの答え（プレゼン中の表示を引き継ぐ）に、設計と仕様を合わせる
- [ ] 4.4 実物（Obsidian）で確かめ、`docs/verification.md` に書く（全画面への切り替えのあとに、全体が収まるか）
- [ ] 4.5 archive して `openspec/specs/` に反映する
