# Proposal

## Why

An export with very many visible nodes does not end well (issue 92). Measured in a headless Chromium with a tall test note: about 1,750 nodes take 36 seconds and come out at 0.58 times the size; about 3,900 nodes fail after 60 seconds of "Exporting…"; about 8,200 nodes fail after minutes. The person waits and gets a picture too small to read, or nothing. The author uses a map of about 8,000 nodes.

The author first asked whether an export could always show every node unfolded. That would send every large map into this wall, so the author decided to keep the export as it is (only the visible nodes) and to refuse an export that is too large, with a message.

## What Changes

- When the nodes to be exported (the chosen node and its visible descendants) are more than 2,000, nothing is exported. A message at the bottom right says that there are too many nodes and what to do (fold branches, or export a branch).
- The refusal comes at once: no picture is made, no save dialog opens, no file is created.
- What is counted is the nodes that would be drawn, not the nodes of the note. A large note exports when enough of it is folded, and a small branch of a large note exports as before.
- Exports of 2,000 nodes or fewer are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `export`: a new requirement "Too many nodes"; "Export messages" names the new message.

## Impact

- `src/ui/parts/exporter.ts` (the count and the limit), `src/ui/mind-map.ts`, `src/obsidian/export-save.ts`, `src/ui/rules/i18n.ts`.
- `test/e2e/export.cjs`.
- `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`.
