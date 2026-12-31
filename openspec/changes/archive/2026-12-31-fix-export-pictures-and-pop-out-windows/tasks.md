## 1. Reproduce

- [x] 1.1 The cut formula, on the test harness with the real MathJax 3 and 4
- [x] 1.2 The empty video, and the gif on its first showing, with the vault at another origin
- [x] 1.3 The dot in a page without a doctype; every other element of a mixed note compared with a page that has one
- [x] 1.4 The help and the viewer after a move
- [x] 1.5 The blank thumbnails: tried with two windows of the test browser, not reproduced

## 2. Fix

- [x] 2.1 `export-image.ts`: the fonts of formulas
- [x] 2.2 `node-media.ts`: videos and gifs of the vault loaded as readable, with the plain way behind it
- [x] 2.3 `styles.css`: the text in the line of the dot
- [x] 2.4 `viewer.ts`, `help-dialog.ts`: the window at the time of opening
- [x] 2.5 `node-media.ts`, `stage.ts`: new canvases after a move

## 3. Tests

- [x] 3.1 The harness: the other window without a doctype, and a map that is moved while it is open
- [x] 3.2 A test for each fault, which fails without its fix (for the blank thumbnails, that the canvases are new ones with the same pictures)
- [x] 3.3 Lint, build, structure check, unit tests and the whole interaction suite pass

## 4. Documents

- [x] 4.1 `docs/design-notes.md`, `docs/verification.md`

## 5. The real Obsidian

- [x] 5.1 All five on Windows (item 55 of `docs/verification.md`), the blank thumbnails with several moves there and back
