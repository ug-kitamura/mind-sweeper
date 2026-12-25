## Why

A node that is cut (or copied) in the map and pasted somewhere its kind cannot be written changes kind to fit the place, just as a dragged node does (a heading pasted on a bullet becomes a bullet). A drag, and a move with `Ctrl+arrow`, show the notice "Changed a heading to a bullet to fit where it was placed." at the bottom right, but a paste shows nothing.

The author (2026-12-25 20:21): when a node is cut and pasted and its kind changes from the original, the message at the bottom right should appear too; it appears for drag and drop and for `Ctrl+arrow`, but not for paste.

The cause: the notice compares the tree before and after a command by node id (`kindChanges`). Pasted nodes are fresh copies with new ids, so they count as "newly added nodes" and are never compared.

## What Changes

- When nodes that were copied or cut in a map are pasted and their kind changed to fit the place, the same notice appears at the bottom right. The original kind is the kind the node had when it was copied or cut.
- Copy and paste is treated the same as cut and paste (both paste the remembered tree through the same path, and the surprise for the user is the same).
- Text pasted from another app is not reported, as before: it has no node whose kind the user saw, and a notice on every plain line pasted into a list would be excessive (the author's policy: avoid excessive display).

## Impact

- Spec `messages`: the requirement "Notice of changes made to fit the place" is modified.
- Code: `domain/kinds.ts` (`kindChanges` takes the original kinds of pasted nodes), `editor/state.ts` (`mutate` and `commit` pass them), `editor/editor.ts` (`paste` collects them).
- Tests: unit (`test/editor.test.ts`), interaction (`test/e2e.cjs`).
