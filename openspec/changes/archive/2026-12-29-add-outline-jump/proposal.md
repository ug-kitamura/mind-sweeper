## Why

Obsidian's outline (the core plugin in the right sidebar) lists the headings of the note in the active pane. When the pane shows the note as Markdown, choosing a heading scrolls the note to it, and the outline marks the current heading in gray. When the pane shows the note as a mind map, the outline still lists the headings, but choosing one does nothing on the map and no heading is marked (issue 63, asked by the author on 2026-12-28, target 0.2.1).

## What Changes

- **Jump from the outline**: choosing a heading in the outline while the pane shows the map jumps to that heading's node, as a jump in search does: folded ancestors are unfolded, the node is selected and centered, the zoom stays. The node's own fold state is not changed. The map takes the keyboard focus, as a note does.
- **Orange text**: the text of the node jumped to is painted in the orange of the search keyword, until another node is selected or the note changes.
- **Links to a heading or a block**: a link such as `[[note#heading]]` that opens in a pane showing the map reaches the map the same way, so it jumps in the same way.
- **The outline marks the current heading**: while the pane shows the map, the outline marks in gray the heading the selected node is under (the selected node itself when it is a heading), as it follows the cursor in a note. So the heading chosen in the outline is marked, and the mark follows the selection on the map.

Not in this change:

- A setting to turn any of this off.
- Marking the heading in the outline while the note has changes that are not saved yet beyond what the line numbers give (see design).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `obsidian-integration`: showing the place Obsidian asks for (outline, links to a heading), and marking the current heading in the outline.

## Impact

- `src/domain/markdown/serialize.ts` (the line each node is written on)
- `src/editor/state.ts`, `src/editor/access.ts`, `src/editor/input-rules.ts`
- `src/ui/mind-map.ts`, `src/ui/parts/search-controller.ts`, `src/ui/ports/parts.ts`
- `src/obsidian/view.ts`, `src/obsidian/outline.ts` (new), `src/obsidian/host.ts`
- `styles.css`
- Tests: `test/lines.test.ts` (new), `test/e2e/outline.cjs` (new area), `test/harness.ts`, `test/obsidian-mock.ts`
- `docs/design-notes.md`, `docs/verification.md`, `README.md`, `README.ja.md`
- Marking the heading in the outline calls a method of the outline view that is not part of Obsidian's public API. It is looked for before it is called, and nothing happens when it is not there.
