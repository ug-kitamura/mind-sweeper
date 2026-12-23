## Context

`.hmm-toast` は、`opacity` の `transition`（出るとき 0.2 秒、消えるとき 0.4 秒）でフェードする。`@media (prefers-reduced-motion: reduce)` で `transition: none` にしていた。本人の PC は、この設定が有効だった（Claude のデスクトップアプリのブラウザで `matchMedia('(prefers-reduced-motion: reduce)').matches` が `true`。Obsidian も同じ Chromium なので、同じ値になる）。

## Decisions

- **「動きを減らす」設定でも、フェードする。** `prefers-reduced-motion` の上書きを消す。この設定が減らしたいのは、物が動く・広がる・揺れる効果で、濃さだけが変わるフェードは、その代わりに使ってよいとされている。時間（0.2 秒、0.4 秒）は変えない。
- **ほかの所の `prefers-reduced-motion` は、変えない。** 今ある上書きは、メッセージのものだけ。ノードの位置の動きは、プラグインの設定「アニメーション」で切る（今までどおり）。

## Risks

- フェードも止めたい人には、止める方法が無くなる。濃さが 0.2〜0.4 秒で変わるだけなので、受け入れる。
