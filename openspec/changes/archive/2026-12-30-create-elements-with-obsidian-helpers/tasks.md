## 1. Before starting

- [x] 1.1 The branch has `main` with the other changes of 0.3.1: #109, #110, #111 and the YouTube thumbnails (#118)
- [x] 1.2 Count the places again (`createElement`, `createElementNS`, `createDocumentFragment` under `src/`) and correct the table of design decision 2 for any new detached element
- [x] 1.3 The commit to compare with (`BASE` below): 2a2d17f (`main` with all of them)

## 2. The switch

- [x] 2.1 `test/obsidian-dom.ts`: `installDomHelpers(win)` as in design decision 4 (throws on an unknown option)
- [x] 2.2 `test/harness.ts` installs it before the plugin is loaded
- [x] 2.3 The interaction tests pass with the source unchanged

## 3. The source

- [x] 3.1 `ui/stage.ts`, `ui/parts/node-renderer.ts`, `ui/parts/edges.ts`
- [x] 3.2 `ui/widgets/dom.ts`: one function that puts elements in the place of marks in a text; `placeComments` and `placeIn` use it
- [x] 3.3 `ui/parts/node-media.ts` (thumbnails, copies, the still of a gif)
- [x] 3.4 The other parts: `inline-editor`, `map-buttons`, `messages`, `busy`, `link-suggest`, `pointer/carry`
- [x] 3.5 The widgets: `search-bar`, `palette`, `viewer`, `help-dialog`, `text-marks`, `export-image`, `youtube`
- [x] 3.6 `obsidian/chrome.ts`

## 4. Keeping it

- [x] 4.1 `test/check-structure.mjs` as in design decision 5; try each refused form once and see it fail
- [x] 4.2 An interaction test of the map in another window (`test/e2e/other-window.cjs`; an iframe with its own document): the nodes, a picture, a gif and a video as thumbnails, one of them in a table, the viewer with a step to the next picture, a YouTube video in it, the help, an export; every element is in that document and the pictures are loaded
- [x] 4.3 `docs/design-notes.md`: the source layout (`test/obsidian-dom.ts`), how elements are made and why from the parent, the switch, and that the review can be imitated for this rule
- [x] 4.4 `docs/backlog.md`: the row about `createElement`
- [x] 4.5 `docs/verification.md`: a new entry with the points of "Risks"
- [x] 4.6 `AGENTS.md`: one short line on how to make an element

## 5. Checks

- [x] 5.1 `lint`, `build`, `check:structure`, `check:privacy`, unit tests, all interaction tests
- [x] 5.2 `node test/compare-builds.cjs BASE`: no step differs for another reason than timing (the steps that do also differ between two runs of the same source)
- [x] 5.3 Time of "Expand all" on 8,322 nodes against `BASE` (twelve runs each, alternating): the same
- [x] 5.4 The imitated review rule (design decision 6) reports 0 places
- [x] 5.5 The preview scan of the review on the branch (fcf9fc0, 2026-12-31): the warning is gone and no new one came; what is left are the nine about `!important` and `all` that are kept on purpose
- [x] 5.6 Second round, from the review and the measuring:
  - [x] 5.6.1 The parts of a node are made in the callback of the helper (design decision 3)
  - [x] 5.6.2 `check:structure` also refuses a call of a global helper (`createDiv()` on its own); design decision 5 says so; tried once
  - [x] 5.6.3 `docs/design-notes.md`: the mention of `placeComments`, what the imitated review rule does not see, the numbers of decision 3; `docs/verification.md` 54: the time to unfold a large note
- [x] 5.7 Review of the diff; the findings worth the most go into this list and are done (at most three rounds)

The real Obsidian (pop-out window, speed) is looked at together with the other changes of 0.3.1, before the release.
