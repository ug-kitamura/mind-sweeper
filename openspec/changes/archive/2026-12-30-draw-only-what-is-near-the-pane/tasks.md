## 1. Before the change

- [x] 1.1 Measure main on the test harness (8,322 nodes): panning, zooming, folding, arrow keys, "Expand all", with a trace of where the time goes
- [x] 1.2 Prototype `display: none` outside the pane and measure again
- [x] 1.3 Measure "not appending the empty parts of a node" (dropped)
- [x] 1.4 0.2.2 in the real Obsidian on a PC: the author's report (panning and zooming about 8,000 unfolded nodes very slow) is the state before. Measuring it with a script there was planned and not done

## 2. Rules

- [x] 2.1 `src/ui/rules/camera.ts`: `MANY_NODES` (400, moved from `ANIMATION_NODE_LIMIT`), `DRAW_MARGIN`, `drawnArea`, `touches`, the box of a branch
- [x] 2.2 `test/camera.test.ts`: the area at several zooms and positions, boxes that touch and do not touch, a branch whose ends are both outside but that crosses the area

## 3. Parts

- [x] 3.1 `stage.ts`: the new fields of `NodeView`
- [x] 3.2 `parts/drawn-area.ts` and `DrawnPort` in `ports/parts.ts`; wired in `mind-map.ts`
- [x] 3.3 `viewport.ts`: the pass at the end of `applyTransform`; `reveal` and `center` use the size the layout read
- [x] 3.4 `layout-runner.ts`: measure only what is drawn, clear the flags, write only places that changed, put off the write for nodes that are not drawn, the pass before measuring and (through `applyTransform`) after `place`, and when the pane changes size
- [x] 3.5 `node-renderer.ts`: keep `is-outside` in `sync`, write `className` only when it differs, set the flags, the observer rule, `setOptions` flags everything when a size setting changed; `exporter.ts` draws everything for a picture
- [x] 3.6 `edges.ts`: write `d` and `class` only when they differ; the class on paths outside the area (`drawIn`)
- [x] 3.7 `pointer/carry.ts`: skip nodes that are not drawn
- [x] 3.8 `search-controller.ts`: paint the marks again when a node is drawn again (touch devices)
- [x] 3.9 `styles.css`: `.is-outside`

- [x] 3.10 `styles.css`: the hand, the color of the selection without the focus and the inset of the phone's bar no longer restyle every node (found in the author's trial: grabbing took a second)

## 4. Tests

- [x] 4.1 `test/e2e/large-notes.cjs`: every scenario of the spec delta (drawn count after "Expand all" at 100%, no hole while panning by wheel and by dragging, zooming out, a small map, folding below the number, the same fit and places as with everything drawn, a jump, arrow keys past the edge, the node being edited, a crossing branch, a change outside the pane, the export, a node with a picture)
- [x] 4.2 A touch step: the carried label finds its target on a large map; the painted marks appear on a node that comes into the pane
- [x] 4.3 Lint, build, structure check, unit tests and the whole interaction suite pass
- [x] 4.4 `node test/compare-builds.cjs origin/main`: no difference on ordinary maps (differences only in steps on maps with more than 400 shown nodes, each explained)
- [x] 4.5 Measure again with `bench.cjs` and put the numbers in `design.md` and `docs/design-notes.md`
- [x] 4.6 The elements restyled in one pass by each action on 8,322 nodes (`restyled` in `test/e2e/tools.cjs`; steps in `large-notes.cjs` and, for a phone, `touch-keyboard.cjs`), with a check that the count sees a pass over every node

## 5. Real app

- [x] 5.1 A trial build in the real Obsidian on a PC with a note of 8,322 nodes, tried by the author (2026-12-30): zooming smooth, panning smooth once grabbed, grabbing slow (fixed: 3.10). No measurement with a script was made. What of `docs/verification.md` number 48 was not looked at stays listed there
- [x] 5.2 `docs/design-notes.md` (Look) and `docs/verification.md`
- [x] 5.3 A second trial build on a PC (Windows), tried by the author (2026-12-30): grabbing and panning are fixed

## 6. Finish

- [x] 6.1 Three independent reviews (their findings are fixed: below)
- [x] 6.1.1 Exports of one map run one after another (`exporter.ts`)
- [x] 6.1.2 Every node is measured again when Obsidian reports a style change (`view.ts`, `mind-map.ts`, `node-renderer.ts`)
- [x] 6.1.3 A node drawn on its own is reported to the search; a dragged node gets its new place (`drawn-area.ts`)
- [x] 6.1.4 An export that waited commits the input field when its turn comes, and is given up quietly when its map is gone (`exporter.ts`, `export-save.ts`)
- [x] 6.1.5 A reported style change measures every node only when a drawn one has another size (`layout-runner.ts`, `node-renderer.ts`)
- [x] 6.1.6 No `@property` in `styles.css` (`check-structure.mjs`); an action that the trace has missed fails the guard test
- [x] 6.2 Archive this change
