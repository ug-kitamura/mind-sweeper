# Proposal

## Why

Switching a note between the mind map and the Markdown view loses the place. From the map the note opens at its top, whatever node is selected; from the note the map comes back as it was remembered, whatever line was being read or edited. In a long note the author then has to find the place again on every switch (issue 134, 2027-01-01). The author asked that the switch lands on the same place on the other side.

## What Changes

Decided with the author on 2027-01-01, one question at a time:

- **The place is carried to the very node, not only to its heading.** From the map, the note shows the line of the selected node. From the note, the map selects the node written on the current line.
- **A switch never changes the folds of the map.** When the node of the line is inside a folded branch, the nearest ancestor that is shown is selected instead.
- **Going to the note and straight back leaves the map as it was.** When the node to select is the one the map remembered, the zoom and the position are restored as today. When it is another node, it is selected and centered at the remembered zoom.
- **The current line of a note** is the line of the cursor while that line is on screen, else the first line shown at the top of the pane. The reading view has no cursor and always uses the first line shown.
- **The note shows the line as Obsidian does for a heading chosen in the outline**: scrolled into view, the cursor on it, and its short highlight.

Chosen by the AI and told to the author:

- Every way of switching carries the place (the ribbon button, the command, the button in the header of a note, the menus, "Open as Markdown" on the map). No setting is added.
- With the root selected, the note opens at its top without a highlight, as today, and coming straight back keeps the root. A line before the first node (the properties) selects the root.
- With the cursor out of sight, a blank line at the top of the pane gives the node below it, not the one that has scrolled away above it.
- The reading view cannot scroll the last lines of a note to the top. After a switch to such a line, coming straight back still gives its node.
- The map shows the node by the selection only; the orange of a jump from the outline is not painted.
- With several nodes selected, the node the selection was last moved to decides.
- A switch with no place to carry stays as today: a note opened as a map from the file list while another note is in the pane, a restored pane, going back in history.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `obsidian-integration`: new requirements "The note opens at the selected node", "The map selects the node of the current line of the note", "The current line of a note", "Straight back from the end of a note in the reading view", "The current line is read without relying on Obsidian's internals", "Switching leaves the folds alone", "View of the map after switching from the note"; "Saving the view state" names the new exception.

## Impact

- `src/obsidian/plugin.ts` (both switches), a new `src/obsidian/note-places.ts` (the current line of a note), `src/obsidian/view.ts`, `src/ui/mind-map.ts`, `src/ui/parts/commands.ts`, `src/editor/state.ts` (the line of a node, the shown node of a line).
- `test/obsidian-mock.ts` and `test/harness.ts` (a note pane with a cursor, a scroll position and a mode), unit tests, interaction tests.
- `README.md`, `README.ja.md` (one sentence), `docs/design-notes.md`, `docs/verification.md`.
- No stored data changes. Nothing is added to the build.
