# Proposal

## Why

The author found the `[[` suggestions of the map hard to read and not well designed, compared with those of Obsidian's own editor (2026-12-31): there each suggestion has its name, the path below it in small gray letters and some air, there is room at the right for long names, and the list scrolls. The author also asked for the order to start from the open note and what is near it, and for a quiet sign of the extension on files that are not notes.

## What Changes

- **Look, as in Obsidian's editor**: a wider list (500px, less in a narrow pane), the name on the first line, the folder below it in small gray letters, space between the rows, room at the right. Long names and paths wrap. About five suggestions are seen at once and the rest is reached by scrolling, with a scroll bar. The row under the mouse changes its color.
- **The extension** of a file that is not a note is a small faint label in capital letters at the top right of its row (`PNG`), as in Obsidian's file explorer, and is not repeated in the name. What can be typed does not change: `[[png` and `[[photo.png` still find `photo.png`.
- **Order with nothing typed**: the open note itself, the files in its folder, the files in the folders below it, the files used recently, then the rest of the vault in alphabetical order. Notes and other files are not separated any more (the five and three places of `suggest-every-file` go away).
- **Order with something typed**: the better match first, as before; for an equal match, the same nearness decides instead of "notes first".
- The list holds up to 200 suggestions instead of 8.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-operations`: "Link target suggestions", "Order of link target suggestions" and "The suggestions can be read and do not hide the input".

## Impact

- `src/domain/link-targets.ts` (the order), `src/obsidian/link-suggestions.ts`, `src/ui/ports/host.ts`, `src/ui/parts/link-suggest.ts`, `styles.css`.
- `test/domain.test.ts`, `test/e2e/editing.cjs`, `test/e2e/touch-keyboard.cjs`, `test/harness.ts`.
- `docs/design-notes.md`, `docs/verification.md`.
