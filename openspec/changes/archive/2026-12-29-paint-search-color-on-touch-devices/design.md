# Design

## Decisions

1. **Who draws.** A new entry of the device table, `drawsTextMarks`: false on desktop, true on a tablet and a phone. The cause is the engine (WebKit), not the kind of device, but the engine cannot be asked whether it paints a highlight, and the rule of the source is that differences go through the device table. An Android device gets the rectangles too; they look the same.
2. **Why not the other ways.**
   - `user-select: text` on the painted text makes WebKit paint, but then a long press selects text and shows the system's callout, against the rule that a long press lifts the node.
   - Wrapping the matches in elements rewrites the rendered DOM (forbidden by the spec `search`; Obsidian's renderer owns it).
   - Drawing rectangles on desktop too would be one path instead of two, but the highlight of the browser follows the text by itself, and desktop works; it is left alone.
3. **Where the rectangles are.** Children of the node's element (after its fixed children, so the order of those does not change), absolutely positioned in the node's own coordinates: the browser's rectangles of each range (`getClientRects`), minus the node's corner, divided by the zoom. So they move and scale with the node, and nothing needs redrawing while the view moves. A node that holds rectangles gets `isolation: isolate`, and the rectangles `z-index: -1`: above the node's own background (selection color, the frame of a heading), below its text, as a highlight is.
4. **Clipping.** Tall code, quotes and tables are cut at a height; rectangles are cut to the box of the node's text, so nothing is drawn over what is hidden.
5. **When they are redrawn.** At the same moments as today's painting: after every layout (`FinderPort.repaint`), on every search, and when the jump mark changes. Unlike a highlight, a rectangle does not follow the text between those moments; a layout follows every change of a node's size, so that is enough.
6. **The node being edited** is not painted, as today.

## Risks

- The cause is read from the WebKit bug report and the source; no WebKit is available where the tests run. The interaction tests run the rectangles in Chromium with the device set to a phone and a tablet. The real check is the author's, on an iPhone and an iPad (`docs/verification.md`).
