## 1. Before the change

- [x] 1.1 Show the fault on the test harness, and find what else spoils a picture (loading, closing, hiding the pane, folding, editing, selecting)
- [x] 1.2 Prototype the copy, and compare its pictures with those of main (the sample note, a note with thumbnails, code, a quote, a table and comments, and 160 nodes; the whole map and a branch): the same bytes

## 2. The copy

- [x] 2.1 `src/ui/widgets/export-image.ts`: `renderWorld` without `keep`, ending the reading when the pane is not shown; the second try without thumbnails reads the same element
- [x] 2.2 The copy of the branch (canvases painted, videos as canvases, sizes of images kept, classes taken off) and its class in `styles.css`
- [x] 2.3 `src/ui/parts/exporter.ts`: settle, copy in one step, put the map back, draw from the copy, take the copy away; the comments of `run` and `draw`
- [x] 2.4 `setExporting` removed from `node-renderer.ts` and `ports/parts.ts`

## 3. Closed and hidden

- [x] 3.1 Closing the view stops the reading, and the export answers null without an error; after the reading the picture is still saved
- [x] 3.2 A hidden pane: wait before copying; stop and read again when it is hidden during the reading

## 4. Tests

- [x] 4.1 `test/e2e/export.cjs`: each scenario of the spec delta, each compared with the picture made without a disturbance
- [x] 4.2 The steps of `large-notes.cjs` that look at the page during an export
- [x] 4.3 The new steps fail on main's `src/` (`E2E_SRC`)
- [x] 4.4 Pictures compared with main byte for byte again, with the final code
- [x] 4.5 Lint, build, structure check, unit tests and the whole interaction suite pass

## 5. Documents

- [x] 5.1 `docs/design-notes.md` (Export, Source layout if a file is added), `docs/verification.md`, `docs/backlog.md`

## 6. After the first review

- [x] 6.1 `stillCopy` copies open shadow roots (what another plugin renders into a code block): their content, also nested, and their `adoptedStyleSheets`. On main they are in the picture
- [x] 6.2 The wait for the pane to be shown looks at it again and again with a timer instead of a `ResizeObserver`, which belongs to one window and never reports when the tab is moved to another window meanwhile; `Exporter.destroy` goes, because the wait sees a closed view itself
- [x] 6.3 A test for each, and the areas `export` and `large-notes` pass
