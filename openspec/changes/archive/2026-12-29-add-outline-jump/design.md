## Context

Read from Obsidian's own code (1.8.10 and 1.16.2, the same in both):

- A click on a heading of the outline looks for a pane of the same file whose view is the Markdown view. When there is none, it calls `workspace.getLeaf().openFile(file, { eState: { line } })`, where `line` is the first line of the heading (0-based, from the metadata cache). `openFile` keeps the view of a pane whose view says `canAcceptExtension("md")`, which the map does, and then calls `view.setEphemeralState({ line })`. The map did not implement it, so nothing happened.
- A link with a subpath (`[[note#heading]]`, `[[note#^block]]`) arrives the same way with `eState: { subpath }`.
- The outline marks a heading only through its owner, which is the Markdown view or the active editor. A view of another kind is never asked. The method that sets the mark is `setHighlightedItem(item)` of the outline view; the items are in `tree.root.vChildren.children`, each with `heading` (the cache entry) and its own `vChildren`. None of this is public API.
- The outline rebuilds its list 10 ms after the metadata cache reports a change of the file, and forgets the mark when it does.

## Goals / Non-Goals

**Goals:** the jump and the orange text through the public API only; the mark in the outline with as little reliance on internals as possible, failing silently.

**Non-Goals:** changing what the outline lists; a mark while the outline shows another file.

## Decisions

1. **The entry is `setEphemeralState`.** A number in `line`, or a `subpath` that `resolveSubpath` finds in the file's cache (its `start.line`), is a place to show. Anything else is ignored, so restoring a pane or going back in history does not move the map.
2. **A line is turned into a node by writing the tree out.** `nodeLines(doc)` runs the same writer as `serializeMarkdown` and records the first line of each node (front matter included), so the numbers are those of the file as saved. The node for a line is the last node that starts at or before it; a line before the first node (front matter) gives no node. Going by the line, not by the heading's text, tells two headings with the same text apart. The alternative, counting headings in the cache and in the tree, would depend on both readers finding the same headings.
3. **Unsaved changes.** The cache describes the file as last saved, and the map saves about two seconds after a change. In between, the line can point at a neighbor. Accepted: the outline itself is stale in that window.
4. **The jump is the search jump** (`CommandsPort.jumpTo`): unfold the ancestors, select, center, keep the zoom, show a tall block in full. An input in progress is committed first. A node hidden in a presentation is not jumped to.
5. **The orange text** uses a second CSS highlight (`mind-sweeper-jump`) with the color of the search keyword, over the whole text of the node, because there is no keyword. The search part paints it, next to the keyword. It is removed when another node is selected or the note's content changes. No timer: the author sees where the jump landed for as long as they stay there.
6. **Focus.** When the active view is the outline, the map's pane is made active with focus after the jump, as the outline does for a note, so the arrow keys work at once. A link opened in the background does not take focus.
7. **The mark in the outline** is in one file, `src/obsidian/outline.ts`. It finds the outline views (`getLeavesOfType("outline")`) that show this file, checks that `setHighlightedItem` is a function and that the tree has the expected shape, finds the item whose heading starts on the line, and calls the method (with nothing, to clear). Every step is checked and the whole is inside `try`; when Obsidian changes, the mark is simply not shown. It runs, 100 ms after the last of them: when the selection or the view changes, after a jump, when the cache reports a change of this file (after the outline has rebuilt), and when this pane becomes active.
8. **Which heading is marked:** the selected node when it is a heading, else its nearest heading ancestor; none for a node above the first heading. This is what the outline does for the cursor in a note.

## Risks / Trade-offs

- The mark depends on internals of a core plugin. Mitigation: feature detection, one file, a point in `docs/verification.md` to look at after Obsidian updates.
- A pinned map: `getLeaf()` gives another pane, and Obsidian opens the note as Markdown there. This is Obsidian's behavior for every view but its own and is left alone.
