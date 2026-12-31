## Why

A map that comes to show more than 400 nodes loses its branches and underlines (issue #129, found by the author with "Expand all" on a note of 8,322 nodes in a trial build of 0.3.1). Since issue #112 a line is made with `createSvg("path", "mind-sweeper-edge is-outside")`. `obsidian.d.ts` allows several classes with spaces between them, but Obsidian's `createSvg` hands the string to `classList.add`, which throws. The layout stops there, so the lines are missing, the map is not fitted and the work is done a second time (4.2 s instead of 2.2 s on the author's PC). The interaction tests did not see it, because our stand-in for `createSvg` took what Obsidian refuses.

## What Changes

- A line is made with one class, and `is-outside` is added to it afterwards.
- The stand-in for `createSvg` in the test harness does what Obsidian's does: a class with a space throws, and so does a text, which Obsidian leaves out.
- `npm run check:structure` refuses a call of `createSvg` with a space in its class.
- Nothing else changes for users: the map is as in 0.3.0.

## Impact

- Spec `architecture`: the requirement "The stand-ins refuse what Obsidian refuses" is added.
- Code: `src/ui/parts/edges.ts`.
- Tests: `test/obsidian-dom.ts`, `test/check-structure.mjs`. The area `large-notes` fails without the fix.
- Documents: `docs/design-notes.md`, `docs/verification.md`.
