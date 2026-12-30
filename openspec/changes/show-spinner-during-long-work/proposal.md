## Why

Unfolding thousands of nodes at once still blocks the app: on the test harness "Expand all" on 8,322 nodes takes about 1.6 s after `draw-only-what-is-near-the-pane`, and the author felt about 4 s in the real Obsidian before the two changes for issue #82. Nearly all of it is creating and measuring the elements once, which is needed for every node. During that time nothing on the screen says that the app is working: the old map stays as it was, or, when a note opens unfolded, the pane stays empty.

The author's choice (2026-12-29) is a spinner, not showing the nodes in steps, and one that the export can use too.

## What Changes

- When a change of the tree is about to create the elements of more than 2,000 nodes at once ("Expand all" on a large note, opening a note that is remembered unfolded, unfolding a very large branch, an undo or redo that brings many nodes back), a spinner appears at the center of the pane first, and the nodes are built one frame later, so that the spinner is on the screen while the app is busy. It disappears when the nodes are placed.
- While it shows, keys, the pointer and the wheel do nothing on the map.
- With 2,000 nodes or fewer to create, nothing changes: no spinner, and the change is on the screen as fast as before.
- A message at the bottom right that stays until its work ends (the progress of an export, and of copying an imported file) shows the same spinner to the left of its text, until the text turns into the result.
- The spinner turns by a CSS animation of its own layer, which the browser keeps running while the page's script is busy. It turns whatever the setting "Animation" says: it shows that work is going on.

## Impact

- Spec `messages`: requirements "A spinner while many nodes are prepared", "An input field does not wait for the spinner", "Input while the spinner shows", "A spinner in a progress message" and "The spinner turns while the app is busy" are added.
- Code: a new rule file in `src/ui/rules/` (the number, counting the nodes to create), a new part in `src/ui/parts/` (the spinner and the wait), `layout-runner.ts` and `ports/parts.ts` (the layout is held while the nodes are not built), `viewport.ts` (the whole map is fitted after "Expand all" however long the work took), `inline-editor.ts` (an input field does not wait), `commands.ts` ("Fit to view" fits the map that is about to appear), `keyboard.ts` and `pointer/` (which keys are the map's, a press that is going on), `messages.ts`, `mind-map.ts`, `rules/i18n.ts` (the name read by screen readers), `styles.css`.
- Tests: unit tests for the count, steps in `test/e2e/large-notes.cjs` and `test/e2e/export.cjs`.
- Documents: `docs/design-notes.md` (Look), `docs/verification.md` (number 48), `README.md` and `README.ja.md` only if they describe "Expand all" in a way that changes (they do not today).
- No setting is added.
