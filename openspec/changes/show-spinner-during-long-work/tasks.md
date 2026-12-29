## 1. Rules

- [ ] 1.1 `src/ui/rules/busy.ts`: `BUSY_NODES`, `freshNodes`
- [ ] 1.2 Unit tests: counts shown nodes without an element, stops at the limit, skips what is behind a fold and what a presentation hides

## 2. Parts

- [ ] 2.1 `parts/busy.ts` and `BusyPort` in `ports/parts.ts`: the spinner in the pane, the wait for a painted frame (with the 100 ms fallback), the release when the layout has settled, teardown
- [ ] 2.2 `LayoutPort.hold` in `layout-runner.ts`; restart the wait for rendering on release
- [ ] 2.3 `mind-map.ts`: `refresh` asks the part above the number; no wait while an input is open or resumed; keys and the wheel are stopped while busy; `load` and `destroy` end a wait
- [ ] 2.4 `messages.ts`: `is-busy` on messages that stay until their work ends
- [ ] 2.5 `rules/i18n.ts`: `busy` in both tables
- [ ] 2.6 `styles.css`: the ring, the patch in the pane, the small ring in a message

## 3. Tests

- [ ] 3.1 `test/e2e/large-notes.cjs`: every scenario of the first requirement (the spinner is there on the frame after "Expand all" and before the nodes; gone after the fit; the same fit and places as a build without it; opening unfolded; unfolding one very large branch; undo and redo if the branch has them; 2,000 or fewer is not delayed; a key and a click while it shows do nothing; loading another note and closing while it shows)
- [ ] 3.2 `test/e2e/export.cjs`: the spinner in the progress message and not in the result
- [ ] 3.3 The setting "Animation" off: the spinner still has its animation
- [ ] 3.4 Lint, build, structure check, unit tests and the whole interaction suite pass
- [ ] 3.5 `node test/compare-builds.cjs` against the commit before this change: no difference apart from the new steps

## 4. Real app

- [ ] 4.1 A trial build in the real Obsidian on a PC: `docs/verification.md` number 46 (the spinner turns during the freeze, in both themes)
- [ ] 4.2 `docs/design-notes.md` (Look) and `docs/verification.md`

## 5. Finish

- [ ] 5.1 Review
- [ ] 5.2 Translate nothing (already English); archive this change
