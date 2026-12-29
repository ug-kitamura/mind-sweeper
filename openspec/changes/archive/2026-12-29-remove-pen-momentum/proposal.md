# Proposal

## Why

The author tried the trial build of 0.2.1 on a real iPad with an Apple Pencil and found that a pen should behave as on desktop: lifted after a fast swipe, the view should stay where it is (issue 75). A pen is a precise tool, and a view that slides on after the pen has left it is not what one expects from it.

This reverses `align-pen-momentum-spec` (issue 67, 2026-12-28), which kept the behavior and changed the spec to say that a pen on a phone or a tablet has momentum like a finger. That decision was taken before the author had felt the momentum of the pen as such on a device.

## What Changes

- On Obsidian's mobile app, a pen that pans the view and is lifted while still moving fast no longer carries the view on. Only a finger has momentum.
- Everything else a pen does on a phone or a tablet stays as it is: it follows the rules of a finger (no editing by a second tap, a drag from a node pans, a long press lifts a node, the label chooses the place of a drop).
- The momentum of fingers (pan and pinch), the mouse and desktop are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `pointer-operations`: the requirement "Momentum after a fast swipe" (a pen has no momentum on any device; the scenario of the pen on a tablet is reversed).

## Impact

- `src/ui/rules/pointer.ts` (momentum is told from the pointer itself, not from the kind of rules it follows), `src/ui/parts/pointer/touches.ts`.
- `test/pointer.test.ts`, `test/e2e/touch-motion.cjs`.
- `docs/design-notes.md` (the paragraph on momentum), `docs/verification.md` (item 33).
