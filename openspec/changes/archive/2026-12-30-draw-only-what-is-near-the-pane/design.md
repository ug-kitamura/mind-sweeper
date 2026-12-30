## Context

Issue #82. The first small measure (CSS containment, `contain-node-layout`) made "Expand all" faster and nothing else. This change is the large one the issue describes, in the smallest form that removes the cost: the elements stay, and the browser is told not to draw the ones far from the pane.

The author is away while this is built. The points the issue left "to decide" are decided below by the AI from the measurement, and listed at the end for the author to confirm.

## Measurement

Test harness, `test/harness.html?big=9700` (8,322 nodes, 106,774 elements on the page once unfolded), 1400x820, headless Chromium without a GPU. Main-thread time from the DevTools protocol (`Performance.getMetrics`) and from a trace (`devtools.timeline`); the tools are `bench.cjs`, `cpuprof.cjs` and `trace-expand.cjs` (kept outside the repository, in the project files of the author's AI workspace, with the prototype patch).

After "Expand all" and a zoom to 100% (63 nodes touch the pane, 75 are drawn with the margin):

| 30 steps | task | script | style | layout | pre-paint | paint | hit test |
| --- | --- | --- | --- | --- | --- | --- | --- |
| wheel pan down/up, main | 2,794 ms | 6 | 53 | 0 | 86 | 623 | 663 |
| the same, now | 620 ms | 39 | 256 | 30 | 10 | 30 | 7 |
| wheel pan sideways, main | 2,593 ms | 11 | 49 | 0 | 79 | 559 | 735 |
| the same, now | 290 ms | 30 | 35 | 4 | 5 | 14 | 9 |
| wheel zoom, main | 2,540 ms | 18 | 53 | 164 | 87 | 1,094 | 444 |
| the same, now | 507 ms | 37 | 154 | 29 | 8 | 25 | 7 |
| dragging the background, main | 2,229 ms | 14 | 340 | 0 | 117 | 605 | 162 |
| the same, now | 378 ms | 33 | 140 | 7 | 5 | 12 | 2 |

| one operation | main | now |
| --- | --- | --- |
| folding one branch | 521 ms | 87 ms |
| unfolding it | 941 ms | 79 ms |
| an arrow key (10 presses / 10) | 169 ms | 19 ms |
| "Expand all" | 2,685 ms | 1,596 ms |
| "Collapse all" | 545 ms | 214 ms |

"now" is the implementation of this change (the middle one of three runs, which were within 15% of it). The machine is not steady over a day: main, measured once more right after these runs, took 2,004, 2,140, 2,141 and 2,260 ms for the four rows of steps, 463 and 923 ms for the fold, 175 ms for an arrow key and 2,311 ms for "Expand all". Against that run a step down or up takes 31% of the time, the other steps 14 to 24%. The prototype it was proposed from took 740, 385, 704 and 656 ms for the four rows of steps above, 259 and 184 ms for the fold, 45 ms for an arrow key and 2,079 ms for "Expand all".

The named columns do not add up to the task time on main: the rest is the browser's own bookkeeping per element in the same steps.

What the numbers say:

- A pan step on main costs about 90 ms of main-thread time and almost no script. Painting, the walk before painting and the hit test of the wheel event each go through every element. This does not depend on a GPU, so it is the same in the real app (rastering comes on top there).
- With the nodes outside the pane at `display: none`, those three all but disappear. What is left is the style and layout of the nodes that come into the pane on each step, and about 1 ms of script per step for going through 8,322 records.
- Folding and unfolding one branch and the arrow keys get faster too, because the browser no longer lays out and paints thousands of nodes that moved outside the pane. The script that was left in the prototype (about 25 ms per arrow key, about 90 ms per fold) was the layout writing the place of every node and the path of every branch whether they changed or not, and `reveal` forcing the page's layout right after those writes. "Writing only what changed" below takes most of that away (about 11 ms and 50 ms are left).
- "Expand all" is not solved by this: script 0.5 s, style 0.8 s and layout 0.45 s are the creation and the first measuring of 7,500 new nodes. Not appending the empty parts of a node (checkbox, icon, media, the expand mark) halves the elements (56,842) but was measured to change nothing (2,157 ms against 2,136 ms), so it is not done.

The implementation does better than the prototype on every line, mostly for the reasons under "Writing only what changed": on a large map a place or a path is written only for what is drawn, and nothing reads the page between the writes and the end of a layout.

Compared with main by `compare-builds.cjs`, step by step over the interaction tests: no step on a map of 400 nodes or fewer differs (step 36 ends while a message at the bottom right is about to fade out, and in two of three runs one of the two versions had begun to fade it, once main and once this one). The two steps of main on a map with more nodes that end with it unfolded ("After expand all, the empty list of folds is remembered ...", "Even in a note with more than 1000 nodes, keys respond at once", 1,114 nodes at 20%) differ in two ways: the nodes and branches outside the pane have `is-outside` and an empty box (none of them had been inside the pane), and some of the others are placed a pixel lower or higher, which is the noise of the sizes described under "Measuring". The steps added by this change use what main does not have, so they fail there and are not compared.

## Goals

- On the harness above, a step of panning or zooming at 100% takes less than a third of the main-thread time it takes on main (measured, not asserted in a test with a fixed number of milliseconds; a test asserts the structure: how many nodes are drawn).
- In the real Obsidian on a PC, on a generated note of the same size, panning and zooming an unfolded map feel as they do on a folded one. Judged by the author's trial (2026-12-30: smooth, and grabbing too after the fix below); the measurement with a script in the real app that was planned here was not made.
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
- The pane's size changes one frame before the layout that follows (`ResizeObserver`, then a layout in the next frame). So that a pane that grows does not show an empty strip for a frame, the observer's callback, which runs before the frame is painted, already decides again with the new size.
- The pure parts (`drawnArea(view, width, height, margin)`, `touches(box, area)`) are in `ui/rules/camera.ts` with unit tests. The pane's size is the one the layout already read (it hands it to `update`, and the drawn-area part remembers it; `Viewport.size` stays what `resized` compares with); it is not read from the page on every step, which would force the page's layout.

### When it is decided again

At the end of `Viewport.applyTransform` (every pan, zoom, fit, glide and animated pan step ends there, and every layout does too, after `place`), and at the start of every layout, before anything is measured. The one at the start was not planned at first: a node whose content changed must be drawn before it can be measured, and when 400 nodes or fewer are left everything must be. Both are the same pass (`update`), because a second one that only shows would be one more thing to keep right, and a pass takes about 0.5 ms for 8,322 nodes and as many branches again. It runs in the same task, not in a later frame, so that a reader right after (a test, the export) sees a consistent page.

The pass goes through all records once. It must stay small: no element is read, only numbers kept in the records, and a class is written only when the answer changed. Aim: under 1 ms for 10,000 nodes. If the edges need their parent's record, look it up once per layout, not once per pass.

### What is always drawn

| | why |
| --- | --- |
| the node being edited (`input.editing`) | its input field is inside the node element; `display: none` would take the focus away and commit or lose the input |
| the selected node (primary) | the menu key opens the menu next to its element (`keyboard.ts`), and it is where the user is. It is drawn at once when the selection changes (`paintSelection`), not at the next layout: `End` and then `F2` before a frame has passed opens the input field on it, and an element that is not drawn cannot take the focus |
| the node that holds the focus of the page | a click on a link in a node leaves the focus on the link. Hidden, it would lose it to the page's body, and the arrow keys would no longer reach the map (found while implementing) |
| nodes with the class `is-dragging` | the pointer and the carried label refer to them. Of several selected nodes some can be far away: they are drawn when they are picked up. The class is looked at only when a drawn node is about to be hidden, so the pass still reads nothing from the page for the thousands of others. Like the others that are always drawn they get their place in every pass, also when a layout runs during the drag (a fold in Obsidian's outline; corrected after the review: they were only kept from being hidden) |
| nodes with images or videos (a record flag set by `sync`) | a gif would restart and a video thumbnail reload each time; maps with thousands of pictures are not what this is for |
| nodes that are not placed yet, or whose content `sync` just changed, or whose Markdown is being rendered | they must be measured first |
| everything, while `setExporting(true)` | the export draws the page |

### Measuring

- `LayoutRunner.layout` measures every node that is drawn, on every layout, exactly as today, and skips nodes that are not drawn (their `w` and `h` stay). So on an ordinary map nothing changes, and on a large one the cost follows the pane.
- A record gets a flag "to be measured" when it is created and when `sync` changes its text, kind, level, label, checkbox, icon or classes (which classes change a size is up to the CSS, also a theme's). A flagged node is drawn; the layout clears the flag when it measures it, unless Markdown is still being rendered into it (the record counts the renderings).
- `setOptions` flags every node when the node width or the maximum height of code changed, so all are drawn, measured and then hidden again. The other settings change no size and flag nothing (it takes about a second on 8,000 nodes).
- Entering and leaving a presentation hides and shows the comments inside a line by CSS alone, which `sync` does not see. The nodes that have one are flagged when the mode changes (missing in the first version of this list).
- When Obsidian reports a style change (`workspace.on("css-change")`, which `view.ts` hands to `MindMap.styleChanged`), the next layout first reads the nodes that are drawn (`NodesPort.sizesDiffer`: all are read and nothing is written, so the page is laid out once). If one of them has another size than the one measured last, every node is flagged and everything is laid out; if none has, nothing is done. The steps to this:
  - The first version left styles to the observer below alone. After a larger font each step of panning found some nodes with another size and laid the map out again, so the map drifted by a few pixels per step, and "Fit to view" used bounds that were half old and half new.
  - The second version flagged every node at every report. That was right, but took about 0.9 s on 8,322 nodes even when nothing had changed, without a spinner. How often the real app reports is not known (a plugin can do so at every change of its settings). Now such a report takes about 3 ms, and one that did change sizes takes as long as before.
  - The sizes are compared with the tolerance of the observer, so the noise of another zoom ("Sizes are read from the zoomed page", below) is no difference. The comparison is made before the layout measures anything, also when that layout was asked for by something else.
  - The report can come after the drawn nodes have already been laid out with the new style (the observer sees it first). They then agree with the page while the others are stale. So the renderer remembers that the observer found a difference that nothing on the map explains (not typing, not a rendering, not a picture that loads), until every node is measured again, and the next report counts as a change.
  - With 400 nodes or fewer everything is drawn, and a report lays the map out as before.
- The `ResizeObserver` on the nodes fires when a node is hidden (its size becomes 0) and when it is drawn again. Its callback must not schedule a layout for those: it schedules one only when a drawn node's border box differs from the record's `w` and `h` (tolerance 0.02px, a little more than the 64th of a pixel in which the browser cuts sizes; the observer reports sizes before the zoom, as the record keeps them). That is also the fallback for a style that changes without a `css-change` (a font that finishes loading later, a rule that depends on the window, maybe Obsidian's own font size: `docs/verification.md` number 48): a node whose size changed while it was not drawn is found and corrected when it comes near the pane, with the small shifts described above. With 400 nodes or fewer every callback schedules a layout, as before.
- Sizes are read from the zoomed page, so the same size comes out about 0.001px different at another zoom, and as places are rounded to whole pixels that can move a node by a pixel. On main it does so: of 1,114 nodes laid out at 20% and again at 100%, 200 moved by a pixel. On a large map the nodes would now be measured at different times and zooms, and the places would depend on where the view had been. So there sizes are rounded to the 64ths in which the browser cuts them, which takes the noise away (in the same check no node moves); with 400 nodes or fewer they are rounded to thousandths as before.

### Writing only what changed

- `place` (not animating): `style.transform` is written when the place differs from the one written before (`writePlace` in `stage.ts`; the record remembers the place written last). While only what is near the pane is drawn, `place` only notes the places and the pass that ends the layout writes them, for the nodes that are drawn: also the thousands of nodes that "Expand all" has just made are not written before they are hidden. So a fold near the top of a large map does not touch thousands of elements.
- `Edges.draw`: `d` and `class` are set when the numbers they are made from differ from the ones before (kept per path). A path that is not drawn is not updated until it is drawn, and on a large map a new path starts as not drawn.
- `NodeRenderer.sync`: `className` is written when the string differs.
- `reveal` and `center` read `root.clientWidth` and the pane's rectangle right after the writes; they use the size the layout read at its start instead where that is the same value (not on a device with an on-screen keyboard, where `visibleHeight` must be current).

### Other parts that read node elements

- `pointer/carry.ts`, the label carried by a finger: it reads the rectangle of every node element to find the drop target. It skips nodes that are not drawn (their rectangle is empty, and they cannot be under the label).
- `search-controller.ts`, the rectangles painted on touch devices (`drawsTextMarks`): they are computed from the node's rectangle, so nothing can be painted in a node that is not drawn. When the pass draws nodes again and marks are in use (the search bar is showing or a node was jumped to), the marks of just these nodes are painted after the pass (all of them again on every step of a pan would go through every match). `draw(id)`, which draws a single node outside a pass, tells the search too: the next pass finds that node drawn already and would not (corrected after the review). The CSS highlights on desktop need nothing: a range in a node that is not drawn is painted when the node is.
- `exporter.ts`: on a large map, once it is known that the branch is not over the limit of an export, everything is drawn (`showAll(true)`) and the export waits for one more layout, which measures every node; afterwards `showAll(false)` lets the next layout hide again. It is the exporter that asks, not `setExporting` of the node renderer, which only takes the look of the selection away. Exports of one map run one after another (`Exporter.run` waits for the one before; corrected after the review). `showAll`, `setExporting` and `setExportTop` are each one state of the whole map, so a small export that ended while a large one was still being drawn switched all three off under it, and the large picture came out with blank nodes. The last two could already overlap before this change. Waiting covers all three; counting the calls of `showAll` would have covered one, and refusing or dropping the second export would take something away that works. The messages need nothing: each export has its own box, which says "Exporting…" from the start and turns into its own result. An export draws the map as it is when its turn comes, with the folds and the text of that moment; keeping a copy of the map as it was at the asking would mean drawing a map that is not on the page. So the input field is committed when the export is asked for and again when its turn comes, up to the moment the picture is begun (`Exporter.settle`). The first version left the field open there, not to commit in the middle of a word, and the picture then showed the open field and was wider (corrected after the third review). When the map is gone by then (another note, a closed view), the export is given up: one message on a map that still lives (equal messages are not stacked), nothing in the console.
- The tests' helpers that read `getBoundingClientRect` of a node get an empty rectangle for a node that is not drawn; only steps on maps with more than 400 shown nodes can meet this.

### An action restyles only what it is about

The author's trial of this change in the real Obsidian on a PC (8,322 nodes unfolded, 2026-12-30): zooming and, once the background was grabbed, panning were smooth, but grabbing took about a second, in which moving the mouse did nothing. The press put `is-panning` on the root, which turns its `cursor` to `grabbing`; `cursor` is inherited, so the browser worked out the style again of every element under the root that has one, and once more at the release. How long that takes grows with the size of the style sheets, and Obsidian's are far larger than the test page's: on the test page the press cost 20 to 40 ms, with 1,500 rules added about twice that.

Every action was then looked at with a trace of the browser (`UpdateLayoutTree`, `elementCount`: the elements worked out in one pass, which is the same on every run). The largest pass of each, on the test page at 100% (75 nodes drawn):

| | before | now |
| --- | --- | --- |
| pressing or letting go the background | 16,648 | 4 |
| a step of panning | 25 | 25 |
| starting to drag a node | 16,801 | 158 |
| dropping it (it moves) | 16,841 | 305 |
| undoing the move | 313 | 313 |
| starting an edit (`F2`), opening the search | 8,323 | 8, 18 |
| ending an edit | 8,332 | 12 |
| the focus entering or leaving the map | 8,324 | 4 |
| pressing a node, an arrow key, a click, `Shift` and click | 14 or fewer | the same |
| moving over nodes, a menu | 0 | 0 |
| phone, 384 nodes drawn at 20%: one or two fingers on the background | 16,671 | 52 |
| the same: Obsidian's navigation bar goes or comes | 20,478 | 30 |

There were three causes, all in `styles.css`:

- **The hand.** The world (the element that holds all nodes) has `cursor: grab` of its own. It has no size and nothing in it uses the value (nodes have their own cursor, branches take no pointer), but the change on the root stops there. The hand itself is still the root's, which has the pointer while it is pressed. The pictures of the pointer were compared with the build before in a browser with a window (over the background, pressed, panning, over the panel, dragging a node, over another node, dropped): all the same. An element of its own that takes the pointer capture was considered. It needs no class on the root, but changes where events arrive and what is under the pointer while a node is dragged, for a gain of three elements.
- **The paler color of the selection without the focus.** The rule named `.mind-sweeper-node` as well as `.is-selected`, and the browser went by that class too. It now names only `.is-selected` and `.is-picked`, each written twice to keep its weight.
- **The inset of the phone's navigation bar.** `--mind-sweeper-bottom-inset` on the pane was inherited by every element. The world now sets it to `initial`, and the change stops there as the hand does (30 elements instead of 20,478: the root and what is in it beside the world, such as the panel and the buttons). `0px` instead of `initial` was measured too and changes nothing. The boxes that use the value are children of the root and inherit it from the pane as before. Registering the property as not inherited (`@property`) gave 9 elements, but it is newer than the CSS features the community review already warns about, so it is not used and `npm run check:structure` refuses it.

The fold marks and the "more" buttons are hidden during a drag by `is-dragging` on the root, as before. It is not only hover: the mark of a folded node and the button of a long one always show, and they reach out of the node, where they would take the drop. This restyles two elements for each node that is drawn (158 at 100%, 759 with 376 nodes drawn at 20%, about 1,100 at the start and 1,400 at the drop with 548 drawn at 20% in a window of 2560x1360), not for each node of the map.

Known and accepted, because they happen once and the user waits for them anyway: `is-loading` and `is-waiting` on the root (loading a note, "Expand all"), `is-presenting` (entering and leaving the presentation), the settings written on the root (the width of a node, the height of code), and a change of the theme. The test counts elements, not time, and only with the plugin's own style sheet: a rule of Obsidian or of a theme that restyles everything on a press or a change of focus would not be seen by it.

### Structure

A new part, `src/ui/parts/drawn-area.ts`, owns the decision: whether it is on, the area, the list of what is always drawn, and the class on the node elements. It is asked through a new port, `DrawnPort`: `on` (whether only a part is drawn now), `update(pane?)` (decide again; by the viewport and the layout), `draw(id)` (this node, now; by the selection and by carrying), `showAll(on)` (by the export). The edges part owns the path elements, so it applies the class to them itself, given the area (`EdgesPort.drawIn(area)`). The search is told which nodes are drawn again (`FinderPort.drawnAgain(ids)`). The record of a node (`NodeView` in `stage.ts`) gets the fields the parts share: whether it is outside, whether it is to be measured, how many renderings into it are going on, the place written last to its element, whether it has media.

`viewport.ts` (391 lines) and the others stay under 500 lines.

## What was tried and dropped

- Not appending the empty parts of a node: half the elements, no change in the time of "Expand all" (above).
- `will-change: transform` on the world, always on: dropped in `contain-node-layout`. With only a screenful drawn the world is small to paint, so the reason to try it again is gone.
- One write per frame for the wheel: with a step at 12 to 25 ms it is not needed, and it would change when a reader sees the new view.
- Showing the nodes of "Expand all" in steps: the author prefers a spinner (2026-12-29); see the next change.

## Risks

- A path that reads a node's element and is not listed above. Mitigation: the list was made by searching `src/ui` and `src/obsidian` for every read of geometry; the interaction tests for large maps are extended; the whole suite and `compare-builds` run.
- A stale size of a node that is not drawn. Mitigation: the flag and the observer rule above; a test changes a node outside the pane and compares the places with a build that draws everything, and another does so after a style change that Obsidian reports. A style change that is not reported, or that changes only nodes that are not drawn (a rule for one kind of node, with none of that kind near the pane), leaves the old sizes until the nodes come near the pane; they are then found one by one, with small shifts.
- The same code on phones and tablets (WebKit). `display: none` and `ResizeObserver` behave the same there by the standard; the author checks by hand before the release. `docs/verification.md` lists what to look at.

## For the author to confirm

1. The goal: "an unfolded map of about 8,000 nodes pans and zooms like a folded one on a PC". No number of frames per second is promised for phones.
2. Above 400 shown nodes, what is outside the pane is not drawn; at 400 or fewer everything is.
3. "Expand all" stays one step and gets a spinner in the next change, instead of showing nodes in steps.
4. This is the first of two changes for the issue; the spinner is the second.
