## Context

`Exporter.draw` sets the map up for a picture (everything drawn, no selection color, the line at the head of the branch reduced) and hands `stage.world` to `html-to-image`. That library walks the elements one by one, reads the computed style of each and lets the page run every 16 ms, so it reads for about 10 ms per node. Nothing keeps the map as it was during that time, and nothing notices when it changes.

The issue left three things to decide: where the line is between a picture that is given up and one that is complete; whether an edit of the same note needs care; and which part answers. The author asked for the issues of 0.3.1 to be worked through without stopping, so they are decided here and reported.

## Decisions

### The picture is made from a copy, not from the live map

At the turn of the export, once the map has settled, one synchronous step puts the nodes at their places, copies what belongs to the picture and puts the map back. No frame is painted in between, and no input can come in between.

- The copy: `stage.root` without its children (its classes and variables decide the look: the width of a node, a presentation), in it `stage.world` without its children, in it the lines and the node elements of the branch, copied with their content. Those not in the picture are not copied, so the `keep` filter of `renderWorld` goes.
- A copied `<canvas>` is empty (the thumbnails of gifs, and the reduced copies of pictures): it is painted from the original, unless one side of it is 0. A canvas painted from an unreadable one is unreadable too and is left out of the picture as before. A `<video>` in the copy would start to load: it is replaced by a canvas of the same size with the frame shown now, or an empty one when there is none. A copied `<img>` loads anew too, and whether the browser has it at once depends on how its address may be cached, so one that has loaded keeps its present size.
- `cloneNode` leaves open shadow roots out (what another plugin renders into a code block can have one), and they were in the picture before: each is made again with its content, copied by the same rules, and its `adoptedStyleSheets`. The copy of a custom element can have made its own already; its content is replaced.
- Taken off the copied nodes: the classes of the selection, of a node held or dragged and of a drop target, and `is-outside`; off the copied root: `is-loading`, `is-waiting`, `is-dragging` and `tabindex`.
- The copy lies in the same container as the root, right behind it, so the rules of `styles.css`, of the theme and of Obsidian that go by the ancestors apply to it. Its class puts it over the same area, with `opacity: 0` (not inherited, so it does not reach the picture; `visibility` and `display: none` would), without the pointer, with `aria-hidden`, and with `inert` so that `Tab` does not come to its links. The world in it has no zoom and no position.
- It is taken away when the export ends, however it ends.

So `NodesPort.setExporting` is not needed any more. `EdgesPort.setExportTop` and `DrawnPort.showAll` stay, but only around the step of copying.

Alternatives, measured or thought through:

- *Look at the end of the reading whether the map changed, and start over or give up.* This was the first idea. As the reading takes 3 s for 300 nodes, a user who goes on working would start it over again and again, or lose the export; and an input field that is open when it starts over would have to be committed under the user's hands.
- *Read without letting the page run* (`cloneTimeSliceMs: 0`): the page stands still for 3 to 10 s.
- *Block the map with the spinner while it is read*: the same, only visible. And it would not keep another tab from being shown.

### Closing the view

The root of the map leaves the page. While the copy is still being read (up to the stage `resources` of `html-to-image`, see `onEvent`), the reading finds that the pane has no size any more (see the next section) and ends; the export takes the copy away and answers null; `exportNode` already shows nothing when the map is destroyed. After that stage only the library's own copy is worked on, so the picture is complete and is saved. This is the line the issue asked for. A second try without thumbnails reads the copy again, so it is given up as well.

### The pane is not shown

In a `display: none` tab the browser gives no sizes, and the picture has empty nodes. The export waits until the pane has a size, before it copies the map, and if the pane is hidden while the copy is read, that reading is stopped and begun again from the same copy once the pane is shown. It is noticed by a look at the size before each element is read (in `filter`, by throwing an error of our own) and when the reading ends. A `ResizeObserver` was planned for this, but it reports only when a frame is painted, so it misses a pane that is hidden for less than that and leaves wrong sizes in the picture; and with the look in `filter` no `signal` is needed, for closing either. The wait looks at the size every 100 ms with a timer of the main window: a tab can be moved to another window while it waits, and the timers and observers of a pop-out window end when it closes, which it does when its last tab is moved out.

The exports behind it wait too, as they do for any other reason. Closing the view ends the wait.

Not done: finishing in the background. The copy would have to lie outside the hidden tab, away from the ancestors that Obsidian's and the theme's rules go by, or together with copies of those ancestors, which Obsidian and other plugins could take for real panes. It is noted in `docs/backlog.md`.

### What stays as it is

- Exports run one after another, and one that waits for its turn still draws the map as it is then, with an open input field committed. When its note is gone by then it is given up with the message.
- A theme that changes while the copy is read still reaches the picture. It is rare, and copying the computed styles is the slow work itself.
- `exportNode` needs no new check, because an answer that is a picture is always a whole one.

## Risks

- The copy is a second set of node elements in the pane for some seconds. Anything that looks for nodes in the whole document would find them; the plugin itself looks only from the event target or inside `stage.world`. The interaction tests that count nodes during an export have to look inside the live world.
- An iframe inside a rendered node loads again in the copy. Its content was not in the picture before either when it is of another origin.
