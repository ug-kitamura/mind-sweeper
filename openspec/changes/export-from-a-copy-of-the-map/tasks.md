## 1. Before the change

- [x] 1.1 Show the fault on the test harness, and find what else spoils a picture (loading, closing, hiding the pane, folding, editing, selecting)
- [x] 1.2 Prototype the copy, and compare its pictures with those of main (the sample note, a note with thumbnails, code, a quote, a table and comments, and 160 nodes; the whole map and a branch): the same bytes

## 2. The copy

- [ ] 2.1 `src/ui/widgets/export-image.ts`: `renderWorld` without `keep`, with a signal and a report of the end of the reading; the second try without thumbnails reads the same element
- [ ] 2.2 The copy of the branch (canvases painted, videos as canvases, classes taken off) and its class in `styles.css`
- [ ] 2.3 `src/ui/parts/exporter.ts`: settle, copy in one step, put the map back, draw from the copy, take the copy away; the comments of `run` and `draw`
- [ ] 2.4 `setExporting` removed from `node-renderer.ts` and `ports/parts.ts`

## 3. Closed and hidden

- [ ] 3.1 Closing the view stops the reading, and the export answers null without an error; after the reading the picture is still saved
- [ ] 3.2 A hidden pane: wait before copying; stop and read again when it is hidden during the reading

## 4. Tests

- [ ] 4.1 `test/e2e/export.cjs`: each scenario of the spec delta, each compared with the picture made without a disturbance
- [ ] 4.2 The steps of `large-notes.cjs` that look at the page during an export
- [ ] 4.3 The new steps fail on main's `src/` (`E2E_SRC`)
- [ ] 4.4 Pictures compared with main byte for byte again, with the final code
- [ ] 4.5 Lint, build, structure check, unit tests and the whole interaction suite pass

## 5. Documents

- [ ] 5.1 `docs/design-notes.md` (Export, Source layout if a file is added), `docs/verification.md`, `docs/backlog.md`
