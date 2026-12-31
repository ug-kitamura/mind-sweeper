# Proposal

## Why

While checking 0.3.1, the author asked that `F5`, pressed while working on the map, does the same as the "Fit to view" button, in the normal view and during a presentation alike (2026-12-31). Until now fitting the map needed the mouse, or a hotkey set in Obsidian.

## What Changes

- `F5` fits the whole map, as the "Fit to view" button does. It works in the normal view and during a presentation.
- It does nothing while a node is being edited, in the search bar, and while the modal of images and videos or the table of keyboard shortcuts is open, like the other keys of the map.
- The table of keyboard shortcuts and the README list the key.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-operations`: a new requirement "Key that fits the view".
- `presentation`: `F5` is among what works during a presentation.

## Impact

- `src/ui/rules/keymap.ts`, `src/ui/rules/help.ts`, `src/ui/parts/keyboard.ts`.
- `test/keymap.test.ts`, `test/e2e/view.cjs`.
- `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`.
