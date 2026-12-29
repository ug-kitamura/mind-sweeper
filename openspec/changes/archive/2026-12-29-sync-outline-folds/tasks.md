## 1. Headings and their folds (editor)

- [x] 1.1 `editor/editor.ts`, `editor/access.ts`: `headingFolds()` (every heading with its line, whether it is folded, whether it has children) and `setHeadingFolds(changes by line)`
- [x] 1.2 Unit tests in `test/lines.test.ts`

## 2. Map (ui)

- [x] 2.1 `ui/parts/commands.ts`, `ui/ports/parts.ts`, `ui/mind-map.ts`: `headingFolds()`, `foldHeadings(changes)`; shows the first heading that changed; nothing during a presentation

## 3. Obsidian

- [x] 3.1 `obsidian/outline-folds.ts`: reading and setting the outline's folds with every part checked; what was seen per item; the observer; the timer
- [x] 3.2 `obsidian/view.ts`, `obsidian/host.ts`: the reasons to match (a fold on the map, a load, the pane in front, the cache)

## 4. Tests (interaction)

- [x] 4.1 `test/harness.ts`: the stand-in outline gets folds; `test/e2e/outline.cjs`: both directions, collapse all, list-only headings, unsaved changes, another file, another shape, a presentation

## 5. Documents and checks

- [x] 5.1 `README.md`, `README.ja.md`: one line
- [x] 5.2 `docs/design-notes.md`, `docs/verification.md`
- [x] 5.3 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run check:privacy`, `npm run test:unit`, `npm run test:e2e`
- [x] 5.4 `openspec validate sync-outline-folds --strict`
- [x] 5.5 Archive after the author has checked it in the real Obsidian
