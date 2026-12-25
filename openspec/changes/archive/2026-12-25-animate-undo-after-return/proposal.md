## Why

Since `keep-undo-across-note-switch`, undo and redo work after leaving a note and coming back, but the first undo or redo after coming back makes the whole map blink and the nodes jump to their places instead of moving smoothly (reported by the author on 2026-12-25, after trying it in the real Obsidian). Without leaving, undo and redo animate.

## What Changes

- Undo and redo after coming back to a note look the same as without leaving: nodes that are not affected stay as they are, and nodes that move do so with the usual animation.
- Nothing else changes: when the kept history is used, how long it is kept, and what happens when the note changed while away.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `obsidian-integration`: a new requirement, "Undo after coming back looks the same".

## Impact

- `src/editor/history.ts`, `src/editor/state.ts` (the kept history carries the tree it was taken with; the load carries the node numbers over)
- `test/editor.test.ts`, `test/e2e.cjs`
- `docs/design-notes.md`, `docs/verification.md`
