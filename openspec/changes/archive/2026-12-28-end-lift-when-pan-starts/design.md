## Context

A press on a node is a `NodePress` with a `Hold` (`src/ui/parts/pointer/hold.ts`). `Hold.lift` puts `is-lifted` on the node and `Hold.end` takes it off; `Pointer.end` calls `Hold.end` for the node press it ends. When the press moves for the first time, `firstMove` asks the rule `onFirstMove`. For the answer `pan` it calls `startPan`, which replaces `this.press` with a `Pan`. The node press is not ended on that path, so its hold is never ended and the class stays. By touch the answer is `pan` for a lifted node only when it is the root (while presenting nothing is lifted), which is why only the root shows it.

## Decisions

1. **The hold ends where the press stops being a node press.** `firstMove` calls `press.hold.end()` before `startPan`. The rule `onFirstMove` does not change: what the pointer does is the same, only the cleanup was missing. No new answer is added to the rule for it, because "the press became a pan" already means the hold is over, whatever the reason for the pan.
2. **Not taken: ending the whole press with `end(false)` and starting the pan afterwards.** It would also work, but `end` releases the pointer capture and takes the classes off the map just before `startPan` puts them on again; ending the hold alone says what is meant.
3. **Not taken: not lifting the root at all.** The root lifts for its menu (the author's decision in `add-touch-editing`: held and lifted without moving opens the menu, for the root too), and the mark is how the finger learns that the hold has been long enough.
4. **The mark goes at the start of the pan, not at the lift of the finger.** After the finger has moved, lifting it opens no menu, so from the first movement on the mark would promise something that no longer happens.

## Risks

- None seen for a node other than the root: a lifted node that is moved is carried, and `Pointer.end` ends its hold as before.
