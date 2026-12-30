## Why

On a map with thousands of unfolded nodes, panning and zooming are very slow, and folding one branch or moving the selection with an arrow key lags (issue #82; the author's note of about 8,000 nodes, 2026-12-29). Every node that is not behind a fold is an element on the page and every branch an SVG path, and the browser works through all of them on each step, although only a screenful can be seen.

It was measured (test harness, `?big=9700`, 8,322 nodes unfolded, 100% zoom, headless Chromium without a GPU; main-thread time):

| | main (0.2.2 + containment) | this change |
| --- | --- | --- |
| one wheel step of panning | about 90 ms | 10 to 20 ms |
| one wheel step of zooming | 85 to 115 ms | about 17 ms |
| folding one branch | 0.5 s | 0.09 s |
| unfolding it again | 0.9 s | 0.08 s |
| one arrow key | 0.17 s | 0.02 s |
| "Expand all" | 2.7 to 3.0 s | 1.6 to 1.9 s |

On main, a pan step is spent on painting (about 20 ms), on finding what is under the pointer (about 20 ms, for the wheel event) and on walking all elements before painting; none of it is script. All three go through every node on the page, wherever it is. So the smaller measures listed in the issue (moving the grid, one write per frame) cannot be enough, and the one that was left, drawing only what is in the pane, is needed.

## What Changes

- When more than 400 nodes are shown (the number above which positions are already not animated), a node or a branch that is wholly outside the pane and a margin around it is not drawn: its element stays, with `display: none`. It is drawn again in the same step that brings it near the pane, so nothing is seen to appear late. With 400 nodes or fewer, everything is drawn as before.
- What must stay on the page is always drawn: the node being edited, the selected node, a node with the keyboard focus inside it, nodes being dragged, nodes that show images or videos, nodes that have not been measured and placed yet, and everything while a picture is exported.
- The layout measures the nodes that are drawn and keeps the last measured size of the others. A node whose content changes is drawn until it has been measured again.
- The layout writes only what changed: the place of a node, the path of a branch and the classes of a node are written when they differ from what is on the page. A node that is not drawn gets its place when it is drawn.
- Grabbing the background, dragging a node, editing and moving the focus no longer make the browser work out the style of every node again (in the author's trial on a PC, grabbing took about a second).
- Nothing changes in what the user can do or where things are: the places and sizes of nodes, the bounds used by "Fit to view" and "Expand all", the selection, the search, the jumps, the keys, dragging, the export.
- "Expand all" itself gets only a little faster (most of its time is creating and measuring the elements, which is still needed once for every node). It is followed by a second change that shows a spinner while a long operation runs (the author's idea, 2026-12-29), not by this one.

## Impact

- Spec `map-appearance`: requirements "Only what is near the pane is drawn on a large map", "Not drawing a node changes nothing else", "An action on the map restyles only what it is about" and "What is always drawn" are added. Spec `export`: requirements "Exports run one after another" and "An export draws the map as it is when its turn comes" are added, because everything is drawn only while a picture is made and two exports at a time would end that for each other. Spec `distribution`: `@property` joins the CSS features that `styles.css` does without.
- Code: `src/ui/rules/camera.ts` (the drawn area and the test, pure), a new part in `src/ui/parts/` for what is drawn, `stage.ts` (the record of a node), `viewport.ts`, `layout-runner.ts`, `node-renderer.ts`, `edges.ts`, `search-controller.ts`, `pointer/carry.ts`, `exporter.ts`, `mind-map.ts`, `ports/parts.ts`, `styles.css`; `src/obsidian/view.ts` (a style change reported by Obsidian is handed to the map), `src/obsidian/export-save.ts` (an export whose map is gone).
- Tests: `test/camera.test.ts`, `test/e2e/large-notes.cjs`, and `test/compare-builds.cjs` against main to show that ordinary maps behave the same.
- Documents: `docs/design-notes.md` (Look: the measurement, the decisions, what was dropped), `docs/verification.md` (number 48; 44 to 47 are taken by other changes of 0.3.0).
- No setting is added. No wording is added.
