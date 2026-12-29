## Why

On a map with thousands of unfolded nodes, "Expand all" blocks the app for seconds (issue #82). A profile of the test harness with 8,322 nodes showed that most of that time is the browser recalculating styles: each node is a flex box sized by its content, and nothing tells the browser that the inside of one node cannot affect the others.

CSS containment says exactly that. With `contain: layout style` on every node, "Expand all" on the same map took about half the time. The author tried a trial build in the real Obsidian on a note of about 8,000 nodes and found it a little faster (2026-12-30), and asked for it as a first step of #82, for 0.3.0.

## What Changes

- Every node element gets `contain: layout style`.
- Nothing else changes: the look, the sizes and the positions of nodes stay the same. Panning, zooming and folding one branch are neither faster nor slower; they stay with issue #82.
- Paint containment is not used: the fold mark, the selection ring and the drop marks are drawn outside the node's box and would be cut off.

## Impact

- Spec `map-appearance`: requirement "Containment of nodes" is added.
- Code: `styles.css` (one declaration on `.mind-sweeper-node`).
- Tests: `test/e2e/large-notes.cjs` (one step).
- Documents: `docs/design-notes.md` (the Look section: the measurement, and what was tried and dropped), `docs/verification.md`.
- No setting is added.
