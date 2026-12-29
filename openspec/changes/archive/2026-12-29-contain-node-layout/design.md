## Context

Issue #82 lists smaller measures to try before drawing only what is in the pane. This change is the first of them. It was measured before it was proposed.

## Measurement

Test harness (`test/harness.html?big=9700`, 8,322 nodes, headless Chromium without a GPU, 1400x900), a note that opens folded by its size, then "Expand all". Each variant three times, in alternating order.

| | without | with `contain: layout style` |
| --- | --- | --- |
| "Expand all" until the frame after the layout settles | 3.1 to 4.4 s | 1.8 s |
| of which style recalculation | 1.9 to 3.0 s | 0.6 s |
| 40 wheel steps of panning (main-thread time) | 1.1 to 1.8 s | 1.2 to 1.7 s |
| 40 wheel steps of zooming | 0.9 to 1.4 s | 0.9 to 1.0 s |
| folding or unfolding one branch of 12 nodes | about 0.2 s | about 0.2 s |

So it helps where many elements are created at once, and nowhere else. The author's impression in the real Obsidian (about 8,000 nodes, Windows): "a little faster".

## Decisions

- `layout` and `style`, not `paint`, `size`, `content` or `strict`. `paint` clips what is drawn outside the box (the fold mark sits 13px to the right, the selection ring and the drop marks are shadows). `size` would need the size before the content is laid out, and the layout measures each node from its content.
- `content-visibility: auto` is not used. A node skipped by it reports a placeholder size, and the layout reads the size of every node from its element.
- `will-change: transform` on the element that holds all nodes was measured in the same run and dropped: with 3,446 nodes "Expand all" went from 0.8 s to 9.8 s on the harness (one layer as large as the whole map). It may behave differently with a GPU; it stays a candidate of #82 only in a form that is measured in the real app first.
- Layout containment makes the node the containing block of its absolutely positioned children (it already is one, by `position: absolute`) and keeps its baseline from its parent (the parent does not align nodes; they are placed by `transform`). Inside the node the flex baseline alignment is unchanged.

## Risks

- A theme or snippet that positions something relative to an ancestor from inside a node would now be positioned relative to the node. None is known, and the node was already the containing block.
- Checked by the whole interaction test suite, which compares places and sizes of nodes in many steps.
