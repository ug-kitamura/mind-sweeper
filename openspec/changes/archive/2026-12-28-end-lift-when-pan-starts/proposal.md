## Why

On a phone or a tablet, a finger held on the root for half a second lifts it (the ring and the shadow, `is-lifted`) so that its menu can open at the lift. The root cannot be moved, so moving the finger from there pans the view. After that pan the root keeps the ring and the shadow until the next tap on it, or until the note or a fold changes (issue #65; found while the pointer rules were taken apart, `restructure-4-pointer`, and kept in `docs/backlog.md` until now). The mark says "this node is held", and nothing is held any more.

## What Changes

- When a lifted node is moved and the view pans instead of the node being carried (the root), the mark goes away as the pan starts.
- The spec says so: until now it only said that the node is marked, not when the mark ends.

## Impact

- Spec `pointer-operations`: requirement "The mark of a lifted node ends when the view pans" is added.
- Code: `src/ui/parts/pointer/index.ts` (`firstMove` ends the hold before the pan starts).
- Tests: interaction test `test/e2e/touch-carry.cjs` (the step that holds the root and moves it).
- Documents: `docs/backlog.md` (the entry is removed), `docs/design-notes.md` (the pointer section), `docs/verification.md` (item 33).
