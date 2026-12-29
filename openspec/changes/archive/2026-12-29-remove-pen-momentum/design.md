# Design

## Context

`pointerKind` (`src/ui/rules/pointer.ts`) sorts every pointer into two kinds: `touch` (a finger or a pen where the device follows the rules of touch) and `mouse`. The table `POINTERS` then says, per kind, what differs once something is in progress, and `momentum` was one of its entries. So a pen on a phone or a tablet had momentum simply because it is of the kind `touch`.

## Decisions

1. **Momentum is told from the pointer itself, not from its kind.** A new rule `carriesOn(type, touchRules)` in `rules/pointer.ts` answers whether a pointer of that `pointerType` carries the view on: only `touch` (a finger) where the device follows the rules of touch. The entry `momentum` leaves `POINTERS`, so that no one reads the answer per kind again. The part (`Touches.tracker`) asks the rule and decides nothing.
   - Considered: a third kind `pen`. Dropped: a pen differs from a finger in this one thing only, and a third kind would make every other rule (press, hold, first move, release, menu, carry) answer for three kinds.
   - Considered: a per-device entry in `rules/device.ts`. Dropped: the difference is between pointers, not between devices.
2. **A pen stays of the kind `touch` for everything else.** The author tried those rules with an Apple Pencil on a real iPad (2026-12-27) and found them fine.
3. **A press still stops a movement in progress**, whatever the pointer: a pen put on the map while the view is still gliding from a finger's flick stops it, as before (every press begins with `releaseCenter`).
4. **The pinch needs no change.** Only fingers join a pinch (`pointerType === "touch"`), so the momentum of the zoom was never a pen's.

## Risks

- A browser that reports a finger as `pen`, or a pen as `touch`, would get the other answer. Not seen; iPadOS reports the Apple Pencil as `pen`.
