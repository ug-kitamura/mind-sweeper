## Context

Issue #82. The first small measure (CSS containment, `contain-node-layout`) made "Expand all" faster and nothing else. This change is the large one the issue describes, in the smallest form that removes the cost: the elements stay, and the browser is told not to draw the ones far from the pane.

The author is away while this is built. The points the issue left "to decide" are decided below by the AI from the measurement, and listed at the end for the author to confirm.

## Measurement

Test harness, `test/harness.html?big=9700` (8,322 nodes, 106,774 elements on the page once unfolded), 1400x820, headless Chromium without a GPU. Main-thread time from the DevTools protocol (`Performance.getMetrics`) and from a trace (`devtools.timeline`); the tools are `bench.cjs`, `cpuprof.cjs` and `trace-expand.cjs` (kept outside the repository, in the project files of the author's AI workspace, with the prototype patch).

After "Expand all" and a zoom to 100% (63 nodes touch the pane):

| 30 steps | task | script | style | layout | pre-paint | paint | hit test |
| --- | --- | --- | --- | --- | --- | --- | --- |
| wheel pan down/up, main | 2,794 ms | 6 | 53 | 0 | 86 | 623 | 663 |
| the same, prototype | 740 ms | 93 | 325 | 40 | 12 | 38 | 6 |
| wheel pan sideways, main | 2,593 ms | 11 | 49 | 0 | 79 | 559 | 735 |
| the same, prototype | 385 ms | 84 | 33 | 3 | 6 | 17 | 10 |
| wheel zoom, main | 2,540 ms | 18 | 53 | 164 | 87 | 1,094 | 444 |
| the same, prototype | 704 ms | 82 | 196 | 36 | 10 | 36 | 8 |
| dragging the background, main | 2,229 ms | 14 | 340 | 0 | 117 | 605 | 162 |
| the same, prototype | 656 ms | 83 | 332 | 11 | 7 | 17 | 3 |

| one operation | main | prototype |
| --- | --- | --- |
| folding one branch | 521 ms | 259 ms |
| unfolding it | 941 ms | 184 ms |
| an arrow key (10 presses / 10) | 169 ms | 45 ms |
| "Expand all" | 2,685 ms | 2,079 ms |
| "Collapse all" | 545 ms | 385 ms |

The named columns do not add up to the task time on main: the rest is the browser's own bookkeeping per element in the same steps.

What the numbers say:

- A pan step on main costs about 90 ms of main-thread time and almost no script. Painting, the walk before painting and the hit test of the wheel event each go through every element. This does not depend on a GPU, so it is the same in the real app (rastering comes on top there).
- With the nodes outside the pane at `display: none`, those three all but disappear. What is left in the prototype is the style and layout of the nodes that come into the pane on each step, and about 3 ms of script per step for going through 8,322 records.
- Folding and unfolding one branch and the arrow keys get faster too, because the browser no longer lays out and paints thousands of nodes that moved outside the pane. The script that is left (about 25 ms per arrow key, about 90 ms per fold) is the layout writing the place of every node and the path of every branch whether they changed or not, and `reveal` forcing the page's layout right after those writes.
- "Expand all" is not solved by this: script 0.5 s, style 0.8 s and layout 0.45 s are the creation and the first measuring of 7,500 new nodes. Not appending the empty parts of a node (checkbox, icon, media, the expand mark) halves the elements (56,842) but was measured to change nothing (2,157 ms against 2,136 ms), so it is not done.

## Goals

- On the harness above, a step of panning or zooming at 100% takes less than a third of the main-thread time it takes on main (measured, not asserted in a test with a fixed number of milliseconds; a test asserts the structure: how many nodes are drawn).
- In the real Obsidian on a PC, on a generated note of the same size, panning and zooming an unfolded map feel as they do on a folded one. Measured before and after with the same script (frame intervals while wheel events are sent), and recorded in `docs/design-notes.md`.
- Ordinary maps (400 nodes or fewer shown) behave exactly as before: `test/compare-builds.cjs` against main reports no difference.
- No visible change other than speed. Phones and tablets get the same code; the author checks them by hand before the release.

## Decisions

### `display: none` on the elements, not removing them and not `content-visibility`

- Removing the elements of nodes outside the pane (true virtualization) would also save memory, but a node's size comes from its element, and a title with Markdown is rendered by Obsidian asynchronously. Creating the element again each time a node comes into the pane would show titles a moment late while panning, and a node that was never drawn would have no size at all. Keeping the element and its rendered content costs memory (about 13 elements per node) and nothing per frame.
- `content-visibility: hidden` keeps the node's own box in the walks and needs a size given from outside. `content-visibility: auto` reports a placeholder size for skipped nodes (already dropped in `contain-node-layout`). `visibility: hidden` keeps the layout boxes, so the walks still visit them.
- The class is `is-outside` on the node element and on the path; `styles.css` gives both `display: none`. `NodeRenderer.sync` keeps the class when it rewrites the class list, as it keeps `is-long` and `is-dragging`.

### On only above 400 shown nodes

`ANIMATION_NODE_LIMIT` (400) already divides maps into "positions are animated" and "too many to animate". Using the same number means the animation of positions never meets nodes that are not drawn, and that everything the interaction tests check on ordinary maps runs the old path unchanged. The constant moves to `ui/rules/camera.ts` under a name that says both uses (`MANY_NODES`), and the layout part reads it from there.

When the number of shown nodes falls to 400 or below (a fold, "Collapse all"), everything is drawn again in the same layout.

### The area

The pane, enlarged on every side by `DRAW_MARGIN` screen pixels (200), converted to map coordinates with the current view. The margin is not there to hide a late arrival (the class changes in the same task as the transform, so both reach the screen in the same frame); it covers what is drawn outside a node's box (the fold mark 13px to the right, the selection ring, drop marks, the dots of the search) and keeps nodes at the very edge from flickering in and out on small movements.

- A node is outside when its box (`view.x`, `view.y`, `view.w`, `view.h`, the place it is drawn at) does not touch the area.
- A branch is outside when the box around its curve and underline does not touch the area: from the parent's right edge to the child's right edge across, and from the higher to the lower of the two nodes' boxes down. A long curve whose two nodes are both outside is still drawn when it crosses the pane.
- The pure parts (`drawnArea(view, width, height, margin)`, `touches(box, area)`) are in `ui/rules/camera.ts` with unit tests. The pane's size is the one the layout already read (`Viewport` keeps it in `size`); it is not read from the page on every step, which would force the page's layout.

### When it is decided again

At the end of `Viewport.applyTransform` (every pan, zoom, fit, glide and animated pan step ends there) and after every placement of the layout (`LayoutRunner.place`, which `layout()` follows with `applyTransform` anyway; the pass must run once per layout, not twice). It runs in the same task, not in a later frame, so that a reader right after (a test, the export) sees a consistent page.

The pass goes through all records once. It must stay small: no element is read, only numbers kept in the records, and a class is written only when the answer changed. Aim: under 1 ms for 10,000 nodes. If the edges need their parent's record, look it up once per layout, not once per pass.

### What is always drawn

| | why |
| --- | --- |
| the node being edited (`input.editing`) | its input field is inside the node element; `display: none` would take the focus away and commit or lose the input |
| the selected node (primary) | the menu key opens the menu next to its element (`keyboard.ts`), and it is where the user is |
| nodes with the class `is-dragging` | the pointer and the carried label refer to them |
| nodes with images or videos (a record flag set by `sync`) | a gif would restart and a video thumbnail reload each time; maps with thousands of pictures are not what this is for |
| nodes that are not placed yet, or whose content `sync` just changed, or whose Markdown is being rendered | they must be measured first |
| everything, while `setExporting(true)` | the export draws the page |

### Measuring

- `LayoutRunner.layout` measures every node that is drawn, on every layout, exactly as today, and skips nodes that are not drawn (their `w` and `h` stay). So on an ordinary map nothing changes, and on a large one the cost follows the pane.
- A record gets a flag "to be measured" when it is created, when `sync` changes its text, kind, label, checkbox or icon, and when a Markdown rendering into it settles. A flagged node is drawn; the layout clears the flag after measuring it (only once nothing is pending for it).
- `setOptions` (node width, maximum height of code) flags every node, so all are drawn, measured and then hidden again.
- The `ResizeObserver` on the nodes fires when a node is hidden (its size becomes 0) and when it is drawn again. Its callback must not schedule a layout for those: it schedules one only when a drawn node's border box differs from the record's `w` and `h` (tolerance 0.01px; the observer reports sizes before the zoom, as the record keeps them). That is also how a size that changed while the node was not drawn (a theme, a font, a CSS snippet) is found and corrected when the node comes near the pane.

### Writing only what changed

- `place` (not animating): `style.transform` is written when the place differs from the one written before. For a node that is not drawn the write is put off until it is drawn (the record remembers that its element is stale), so a fold near the top of a large map does not touch thousands of elements.
- `Edges.draw`: `d` and `class` are set when they differ from what was set before (kept per path). A path that is not drawn is not updated until it is drawn.
- `NodeRenderer.sync`: `className` is written when the string differs.
- `reveal` and `center` read `root.clientWidth` and the pane's rectangle right after the writes; they use the size the layout read at its start instead where that is the same value (not on a device with an on-screen keyboard, where `visibleHeight` must be current).

### Other parts that read node elements

- `pointer/carry.ts`, the label carried by a finger: it reads the rectangle of every node element to find the drop target. It skips nodes that are not drawn (their rectangle is empty, and they cannot be under the label).
- `search-controller.ts`, the rectangles painted on touch devices (`drawsTextMarks`): they are computed from the node's rectangle, so nothing can be painted in a node that is not drawn. When the pass draws a node again and marks are in use (the search bar is showing or a node was jumped to), the marks are painted again after the pass. The CSS highlights on desktop need nothing: a range in a node that is not drawn is painted when the node is.
- `exporter.ts`: `setExporting(true)` draws everything before the export waits for the layout to settle, and `setExporting(false)` hides again.
- The tests' helpers that read `getBoundingClientRect` of a node get an empty rectangle for a node that is not drawn; only steps on maps with more than 400 shown nodes can meet this.

### Structure

A new part, `src/ui/parts/drawn-area.ts`, owns the decision: whether it is on, the area, the list of what is always drawn, and the class on the node elements. It is asked through a new port (`DrawnPort`: `update()`, `showAll(on)`), by the viewport and the layout. The edges part owns the path elements, so it applies the class to them itself, given the area by the same port. The record of a node (`NodeView` in `stage.ts`) gets the fields the parts share: whether it is outside, whether it is to be measured, whether its element's place is stale, whether it has media.

`viewport.ts` (391 lines) and the others stay under 500 lines.

## What was tried and dropped

- Not appending the empty parts of a node: half the elements, no change in the time of "Expand all" (above).
- `will-change: transform` on the world, always on: dropped in `contain-node-layout`. With only a screenful drawn the world is small to paint, so the reason to try it again is gone.
- One write per frame for the wheel: with a step at 12 to 25 ms it is not needed, and it would change when a reader sees the new view.
- Showing the nodes of "Expand all" in steps: the author prefers a spinner (2026-12-29); see the next change.

## Risks

- A path that reads a node's element and is not listed above. Mitigation: the list was made by searching `src/ui` and `src/obsidian` for every read of geometry; the interaction tests for large maps are extended; the whole suite and `compare-builds` run.
- A stale size of a node that is not drawn. Mitigation: the flag and the observer rule above; a test changes a node outside the pane and compares the places with a build that draws everything.
- The same code on phones and tablets (WebKit). `display: none` and `ResizeObserver` behave the same there by the standard; the author checks by hand before the release. `docs/verification.md` lists what to look at.

## For the author to confirm

1. The goal: "an unfolded map of about 8,000 nodes pans and zooms like a folded one on a PC". No number of frames per second is promised for phones.
2. Above 400 shown nodes, what is outside the pane is not drawn; at 400 or fewer everything is.
3. "Expand all" stays one step and gets a spinner in the next change, instead of showing nodes in steps.
4. This is the first of two changes for the issue; the spinner is the second.
