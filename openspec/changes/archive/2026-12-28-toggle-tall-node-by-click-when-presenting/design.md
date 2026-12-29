## Context

`onRelease` in `src/ui/rules/pointer.ts` decides what a release without a move does. For a selected node it answers `toggleFold` when the node has children, and `edit` otherwise (mouse only). It does not know whether a presentation is running: the editor refuses `edit` in view-only mode. The command `toggleFold` already toggles a tall node without children (that is what `Space` runs), and brings the node into view afterwards.

## Decisions

- **The rule gets two more facts, `presenting` and `tall`.** `tall` is `NodesPort.isLong` (taller than the configured height, whether cut or shown in full). When the released node was selected, is not on a link, has no children, and `presenting && tall`, the answer is `toggleFold`. Otherwise as before. The decision stays in the rule; the part only gathers the facts.
- **The same command as `Space`.** The step is `toggleFold` of the catalog, so the view afterwards is the same as with `Space`, and the same as with `→` (opening) and `Backspace` (closing), which the author asked for (2026-12-28).
- **Touch too** (the author, 2026-12-28). A tap first selects (`select`) and then toggles, as for a node with children.
- **Links.** `onNodePress` already turns `onLink` off during a presentation, so a click on a link inside a selected tall node reaches the same branch. Nothing to add (the author, 2026-12-28: links are not followed in a presentation, as before, so such a click toggles).
- **Only during a presentation.** In the normal view the click on a selected block node edits; toggling there would take the click away from editing. Not asked for.

## Risks / Trade-offs

- A node that is a little taller than the configured height toggles by a small amount, which can look like nothing happened → the mark below still shows which way it is.
