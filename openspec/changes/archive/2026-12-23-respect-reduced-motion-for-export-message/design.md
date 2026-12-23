## Decisions

- **`@media (prefers-reduced-motion: reduce)` で `transition: none`。** `fade-export-message-with-reduced-motion` の前の作りに戻す。出すときは、次の描画で、すぐ不透明になる。消すときは、すぐ透明になり、少しあと（`MESSAGE_FADE_MS`）に DOM から外す。出ている時間（5 秒）、位置、クリックで消える動きは、変えない。
- **プラグインの設定「アニメーション」は、見ない。** これは、ノードの位置の動きの設定。本人の言う「アニメーション on / off」は、直前のやりとりで案内した Windows の「アニメーション効果」のことと読んだ（本人に、そう読んだと伝える）。
- 設定は、開いている間に変わっても、CSS のメディアクエリなので、その場で効く。
