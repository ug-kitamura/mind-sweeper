# Proposal

## Why

The `[[` suggestions list every file of the vault (`suggest-every-file`, issue 110), and a file that is not a note is told apart only by the extension at the end of its name. The author asked for a quiet label for the extensions other than `.md`, the way Obsidian's file explorer shows them (2026-12-31).

## What Changes

- In the list, a file that is not a note is shown by its name without the extension, and its extension in capital letters (`PNG`, `MP4`, `PDF`) as a small, faint label at the right end of the row, as in Obsidian's file explorer. A note has no label.
- What can be typed to find a file, the order, and what is inserted do not change: `[[png` and `[[photo.png` still find `photo.png`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-operations`: "Link target suggestions" and "The suggestions can be read and do not hide the input" (the extension is a label).

## Impact

- `src/obsidian/link-suggestions.ts`, `src/ui/ports/host.ts` (`LinkSuggestion.label`), `src/ui/parts/link-suggest.ts` (one more element in a row), `styles.css`.
- `test/e2e/editing.cjs`, `docs/design-notes.md`, `docs/verification.md`.
