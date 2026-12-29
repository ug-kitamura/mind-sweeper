## Why

During a presentation a tall code, quote or table node (taller than the configured height) can be opened and closed only with the small mark below it, `Space`, `Backspace` or `→`. A click on the selected node does nothing there, because the click that edits in the normal view is refused. The presenter has to aim at a small mark in front of an audience (issue 64).

## What Changes

- During a presentation, a click on a selected tall code, quote or table node toggles it between cut at the configured height and shown in full: the first click selects, every later click toggles, as for a node with children.
- The same holds for a tap (touch and pen).
- A click on a link inside such a node toggles it too (links do not open during a presentation and count as the node, as before).
- The view after the toggle is the same as after `Space`, `→` or `Backspace` on that node.
- The normal view does not change: a click on a selected code, quote or table node still edits (mouse) or does nothing (touch).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `presentation`: a click on a selected tall node toggles it; a link inside counts as the node for this too.

## Impact

- `src/ui/rules/pointer.ts` (`onRelease`), `src/ui/parts/pointer/index.ts` (hands over the two new facts).
- `test/pointer.test.ts`, `test/e2e/editing.cjs`.
- `README.md`, `README.ja.md` (one sentence in "presentation mode"), `docs/design-notes.md`, `docs/verification.md`.
