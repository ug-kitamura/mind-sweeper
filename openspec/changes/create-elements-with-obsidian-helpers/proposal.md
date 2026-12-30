## Why

The community review lists the warning "Uses `document.createElement` instead of Obsidian's `createEl` helpers" for every place where the plugin makes an element: 59 of the 73 warnings of 0.2.2, and 61 places in 17 files today. With them in the list a new warning is hard to see. The author put this off for 0.3.0 and wants it for 0.3.1 (issue #112): in Obsidian its own helpers are used, where Obsidian is not there (the interaction tests, the recording of short videos) a function of ours takes their place, and the switch is in one place.

## What Changes

- The screen makes its elements with the helpers Obsidian adds to every node (`createEl`, `createDiv`, `createSpan`, `createSvg`), called on the node the element goes into.
- The test harness, which is also what short videos are recorded on, installs stand-ins for the helpers when it starts (`test/obsidian-dom.ts`). That is the one switch. The plugin knows only one way, and nothing for tests ships in `main.js`.
- `npm run check:structure` refuses `createElement`, `createElementNS` and `createDocumentFragment` anywhere under `src/`, and a function of our own named like one of the helpers.
- An interaction test runs the map in another window than the one the plugin was loaded in.
- Nothing changes for users: same elements, same look, same speed.

## Impact

- Spec `architecture`: the requirement "Elements are made with Obsidian's helpers" is added.
- Code: 16 files in `src/ui/`, `src/obsidian/chrome.ts`. The `ui` layer still imports nothing from `obsidian`.
- Tests: `test/obsidian-dom.ts` (new), `test/harness.ts`, `test/check-structure.mjs`, `test/e2e/` (an area for another window).
- Documents: `docs/design-notes.md`, `docs/backlog.md`, `docs/verification.md`.
- Order: after #109, #110 and #111 are in `main`, because they touch the same files. The version number is not raised here.
