## 1. Rules

- [x] 1.1 `src/ui/rules/busy.ts`: `BUSY_NODES`, `freshNodes`
- [x] 1.2 Unit tests: counts shown nodes without an element, stops at the limit, skips what is behind a fold and what a presentation hides

## 2. Parts

- [x] 2.1 `parts/busy.ts` and `BusyPort` in `ports/parts.ts`: the spinner in the pane, the wait for a painted frame (with the 100 ms fallback), the release when the layout has settled, teardown
- [x] 2.2 `LayoutPort.hold` in `layout-runner.ts`; restart the wait for rendering on release; the time of refitting is not used up by the hold, and the whole map is fitted however long the work took (`viewport.ts`); `idle` waits for the release
- [x] 2.3 `mind-map.ts`: `refresh` asks the part above the number; no wait while an input is open (`inline-editor.ts` ends one before it opens a field); input is dropped while busy, also in `handleKey`; `load` and `destroy` end a wait
- [x] 2.4 `messages.ts`: `is-busy` on messages that stay until their work ends
- [x] 2.5 `rules/i18n.ts`: `busy` in both tables
- [x] 2.6 `styles.css`: the ring, the patch in the pane, the small ring in a message

## 3. Tests

- [x] 3.1 `test/e2e/large-notes.cjs`: every scenario of the first requirement (the spinner is there on the frame after "Expand all" and before the nodes; gone after the fit; the same fit and places as a build without it; opening unfolded; unfolding one very large branch; undo and redo if the branch has them; 2,000 or fewer is not delayed; a key and a click while it shows do nothing; loading another note and closing while it shows)
- [x] 3.2 `test/e2e/export.cjs`: the spinner in the progress message and not in the result
- [x] 3.3 The setting "Animation" off: the spinner still has its animation
- [x] 3.4 Lint, build, structure check, unit tests and the whole interaction suite pass
- [x] 3.5 `node test/compare-builds.cjs` against the commit before this change: no difference apart from the new steps (four older steps ended apart in time only: two while a message was fading out, which did not differ when run again; two by the momentum of a swipe or a pinch, which also differs between runs of the old source)

## 4. Real app

- [x] 4.1 Moved to `docs/verification.md` number 49: whether the spinner turns during the freeze in the real Obsidian on a PC, in both themes, has not been looked at. It is left to the author's final check before the release
- [x] 4.2 `docs/design-notes.md` (Look) and `docs/verification.md`

## 5. Finish

- [x] 5.1 Three independent reviews (their findings are fixed: below)
- [x] 5.1.1 "Fit to view" while the spinner shows fits the map that appears (`commands.ts`, `viewport.ts`)
- [x] 5.1.2 The field of a node that is not placed yet takes the focus (`styles.css`)
- [x] 5.1.3 Keys outside the map go on (`keyboard.ts`, `mind-map.ts`)
- [x] 5.1.4 A press that is going on when the wait starts is dropped (`pointer/`, `mind-map.ts`)
- [x] 5.1.5 A change of the tree during the wait leaves the first fit whole (`viewport.ts`)
- [x] 5.1.6 The test of the input sends `copy`, `cut` and `paste` events
- [x] 5.2 Translate nothing (already English); archive this change
