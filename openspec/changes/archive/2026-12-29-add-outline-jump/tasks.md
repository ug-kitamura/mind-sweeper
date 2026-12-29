## 1. Lines of the nodes (domain, editor)

- [x] 1.1 `domain/markdown/serialize.ts`: `nodeLines(doc)`, the first line of each node as written
- [x] 1.2 The node for a line and the heading a node is under are small enough to live in the editor (1.3); nothing was added to `domain/navigation.ts`
- [x] 1.3 `editor/state.ts`, `editor/access.ts`: `nodeAtLine(line)`, `headingLine(ref)`
- [x] 1.4 Unit tests: `test/lines.test.ts`: lines with front matter, blank lines, blocks and nested items; after a change; the node for a line; the heading line

## 2. Jump and color (ui)

- [x] 2.1 `ui/ports/parts.ts`, `ui/parts/search-controller.ts`: the mark of the node jumped to (`mind-sweeper-jump`), painted with the keyword, removed on another selection or a content change
- [x] 2.2 `ui/mind-map.ts`: `jumpToLine(line)`, `headingLine()`
- [x] 2.3 `styles.css`: the color

## 3. Obsidian

- [x] 3.1 `obsidian/view.ts`: `setEphemeralState` (`line`, `subpath`), focus when asked from the outline
- [x] 3.2 `obsidian/outline.ts`: marking the heading in the outline, with every step checked
- [x] 3.3 `obsidian/view.ts`, `obsidian/host.ts`: when the mark is set again

## 4. Tests (interaction)

- [x] 4.1 `test/obsidian-mock.ts` and a new area `test/e2e/outline.cjs`: jump (folded ancestors, own fold kept, same text twice, zoom kept, no place, front matter, while editing, during a presentation), color (painted, removed), the mark in a stand-in outline (after a jump, following the selection, another shape)

## 5. Documents and checks

- [x] 5.1 `README.md`, `README.ja.md`: one line on the outline
- [x] 5.2 `docs/design-notes.md`, `docs/verification.md`
- [x] 5.3 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run check:privacy`, `npm run test:unit`, `npm run test:e2e`
- [x] 5.4 `openspec validate add-outline-jump --strict`
- [x] 5.5 Archive after the author has checked it in the real Obsidian
