# Proposal

## Why

While 0.3.1 was being checked, the author asked for the characters that match the typed text to be bold in the `[[` suggestions, as in the list of Obsidian's own editor: only in the file name, not in the path (2026-12-31). Without it one cannot see at a glance why a file is listed.

## What Changes

- In a suggestion for typed text, the matching characters of the name are bold. The folder below the name and the label of the extension stay as they are, also when they match.
- Nothing is bold while nothing is typed after `[[`.
- Which files are listed, and in which order, does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-operations`: a new requirement "Matching characters of a suggestion are bold".

## Impact

- `src/domain/link-targets.ts` (which characters of the name match), `src/obsidian/link-suggestions.ts`, `src/ui/ports/host.ts`, `src/ui/parts/link-suggest.ts`, `styles.css`.
- `test/domain.test.ts`, `test/e2e/editing.cjs`, `test/obsidian-mock.ts`.
- `docs/design-notes.md`, `docs/verification.md`.
