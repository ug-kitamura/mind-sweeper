## 1. Links

- [x] 1.1 `test/markdown.test.ts`: `findYouTubeLinks` (bare, `<…>`, `[…](…)`, with punctuation, code, comments, escaped, HTML, other addresses)
- [x] 1.2 `src/domain/links.ts`, `src/domain/media.ts`, `src/ui/parts/node-media.ts`
- [x] 1.3 `test/e2e/media.cjs`: nodes, a table, a quote, the viewer, nothing asked for other addresses

## 2. The player

- [x] 2.1 `test/e2e/media.cjs`: `Ctrl` + wheel while it plays, after a click, the limits, no reload; `Space`; the keys after a click; `Tab`
- [x] 2.2 `src/ui/widgets/youtube.ts`, `src/ui/widgets/viewer.ts`

## 3. The places of thumbnails

- [x] 3.1 `test/e2e/media.cjs`: with and without a text, 1 to 9 thumbnails, label, check and icon, a centered column, a quote, a line that held only an image; `test/markdown.test.ts`: an embed of a video as a link
- [x] 3.2 `src/ui/parts/node-media.ts`, `src/ui/widgets/dom.ts`, `src/domain/links.ts`, `styles.css`

## 4. Documents

- [x] 4.1 `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`
- [x] 4.2 Lint, build, structure, versions, privacy, unit and interaction tests pass

## 5. Finish

- [x] 5.1 The points to look at in Obsidian are in `docs/verification.md` (59 and 60). The author chose to merge first and to look at them together with the other changes of 0.3.1
- [x] 5.2 Archive
