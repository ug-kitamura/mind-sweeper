## Context

コード・引用・表の入力欄は `textarea`。`textarea` は中身に合わせて幅を変えないので、ノードに決まった幅を付けている。高さは、打つたびに `scrollHeight` で合わせている。

## Decisions

- **幅は、見えない写し（同じ書体の `white-space: pre` の要素）で測る。** 入力欄の文字をそのまま写し、その幅に、入力欄の左右の余白と、カーソルの分の少しの余裕（1 文字分）を足して、入力欄の `width` にする。打つたび（`input`）と、`Tab` での字下げ、改行のあとに測り直す。
  - CSS の `field-sizing: content` は、Obsidian の古い版（Chromium 123 より前）で使えないので取らない。
- **上限**は、今のノードの幅（`min(--hmm-node-max-width, 40em)`）。ノードには `max-width` として残し、超える行は折り返す（高さは今までどおり合わせる）。
- **下限**は 8em。
- 写しは、編集を終えたら消す。

## Risks / Trade-offs

- 幅が打つたびに変わるので、右隣（子は無いが、折りたたみの丸など）が動く。レイアウトは `ResizeObserver` が拾う。
