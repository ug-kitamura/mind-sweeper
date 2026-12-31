## Why

Four faults were found while 0.3.1 was checked in the real Obsidian (Windows). All of them are in 0.3.0 too.

- The lower half of a formula is cut off in an exported picture (issue #121).
- The thumbnail of a video is an empty box in an exported picture (issue #122).
- In a map in a pop-out window the bullet dot sits at the upper left of its text (issue #123).
- After a map is moved to a new window, its help and its viewer open in the window it came from (issue #124).

A fifth was found there while the fixes of these four were checked. Whether 0.3.0 has it too was not looked at.

- After a map is moved back from a pop-out window, the thumbnails of its videos and gifs are blank (issue #126).

## What Changes

- The fonts of MathJax, with which Obsidian draws formulas, are put into an exported picture that has formulas. Other fonts are still left out.
- A video or a gif of the vault is loaded as a file that may be read, so that its frame can be put into the picture. When that is refused it is loaded as before.
- The line of the bullet dot gets an empty text, so that the dot has the same place in a page without a doctype, which a pop-out window is.
- The help and the viewer ask for the window when they open instead of keeping the first one.
- When the map is shown in another window, the thumbnails that are canvases get new canvases with the same pictures.

## Impact

- Specs: `export` ("Things that cannot be rendered"), `map-appearance` ("Kind labels"), `obsidian-integration` (two requirements added).
- Code: `src/ui/widgets/export-image.ts`, `src/ui/parts/node-media.ts`, `src/ui/widgets/viewer.ts`, `src/ui/widgets/help-dialog.ts`, `src/ui/stage.ts`, `src/ui/mind-map.ts`, `styles.css`.
- Tests: `test/e2e/export.cjs`, `test/e2e/other-window.cjs`, and the harness, whose other window is now a page without a doctype.
- Documents: `docs/design-notes.md`, `docs/verification.md`.
- No setting, no wording and nothing in the README changes. Pictures without formulas, videos and gifs are as before.
