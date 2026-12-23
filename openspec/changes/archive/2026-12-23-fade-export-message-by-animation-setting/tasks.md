## 1. 直し

- [x] 1.1 `src/core/canvas.ts`: `showMessage` が `options.animate` を見る
- [x] 1.2 `styles.css`: `transition` を `is-fading` に移し、`prefers-reduced-motion` の上書きを消す
- [x] 1.3 `src/i18n.ts`: 設定「アニメーション」の説明
- [x] 1.4 `test/e2e.cjs`: 設定がオフならフェードしない。OS の「動きを減らす」でも、設定がオンならフェードする
- [x] 1.5 `AGENTS.md`: 誤りになった 1 文を直す

## 2. 確かめ

- [x] 2.1 `npm run lint`、`npm run build`、`npm run test:unit`、`npm run test:e2e`
