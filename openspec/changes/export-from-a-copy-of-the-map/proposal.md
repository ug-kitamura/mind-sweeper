## Why

An export reads the map on the page for seconds, and the map can change under it (issue #109). The picture then comes out wrong, and it is saved and reported as exported all the same.

It was measured on the test harness (headless Chromium): of the 5.8 s that the export of 319 shown nodes takes, the first 3.2 s read the page; of the 20 s for 1,008 nodes, 10 s. In that time each of these spoiled the picture:

| done while the page is read | the picture on main |
| --- | --- |
| another note is loaded into the view | nodes missing, icons as large black shapes |
| the view is closed | nodes missing |
| another tab is shown in front of the map | nodes empty |
| a branch is folded | nodes missing or moved |
| a node is edited | the open input field, nodes at new places |
| another node is selected | the selection color in the picture |

Only the first two are in the issue. The other four have the same cause, and showing another tab or going on working is what a user does while a long export runs.

## What Changes

- When the turn of an export comes, the nodes and lines to draw are copied in one step (0 to 3 ms for 160 nodes), and the picture is made from that copy. What is done on the map afterwards does not reach the picture: editing, folding, selecting, undo, a reload from outside, and loading another note. The export is finished and saved as the map was at that moment.
- When the view is closed while the copy is still being read, the export is given up: no file, no message, no error in the console. When the copy has been read, the picture is complete and is saved as before.
- When the pane is not shown (another tab is in front of it), an export waits until it is shown again and then reads the copy anew. The browser does not give the sizes of what is not shown.
- The map itself is no longer changed for as long as a picture is made. The color of the selection stays on the screen, and on a large map what is far from the pane is hidden again at once.
- The pictures themselves are the same as before (checked byte for byte with a prototype).

## Impact

- Spec `export`: the requirements "What is done while a picture is made does not reach it", "Closing the view while a picture is made" and "An export waits while its pane is not shown" are added; the present ones stay. Spec `map-appearance`: "What is always drawn" says that everything is drawn while the map is copied, not for the whole export.
- Code: `src/ui/parts/exporter.ts`, `src/ui/widgets/export-image.ts`, `src/ui/parts/node-renderer.ts` and `src/ui/ports/parts.ts` (`setExporting` goes), `src/ui/mind-map.ts` (closing), `src/obsidian/export-save.ts` (comments at most), `styles.css` (where the copy is kept).
- Tests: `test/e2e/export.cjs`, `test/e2e/large-notes.cjs`.
- Documents: `docs/design-notes.md` (Export), `docs/verification.md`, `docs/backlog.md`.
- No setting, no wording and nothing in the README changes.
