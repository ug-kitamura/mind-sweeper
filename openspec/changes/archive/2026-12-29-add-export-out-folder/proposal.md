# Proposal

## Why

Exported PNG and PDF files are saved in the same folder as the note (or where a dialog says). A folder that holds a map fills up with exports, and keeping them apart in a subfolder means moving each file by hand. The author asked for a choice that saves them in an `out` folder beside the note.

## What Changes

- The setting "Export location" gets a third choice, shown second: "The out folder beside the note" (the folder `out` in the note's folder, created when missing).
  - "Same folder as the note" (default; as before)
  - "The out folder beside the note" (new)
  - "Ask every time" (as before)
- In the `out` folder a duplicate name gets a number, as in the note's folder. The message reports the place, including `out/`.
- The default, the names of the files, the dialog of "Ask every time" (it still opens at the note's folder) and its fallback where no dialog is available (the note's folder) are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `export`: "Location and name" (a third place, the `out` folder beside the note).

## Impact

- `src/domain/names.ts` (`exportFolder`, the choices), `src/obsidian/export-save.ts`, `src/obsidian/stored-data.ts`, `src/obsidian/settings-tab.ts`, `src/ui/rules/i18n.ts`.
- `test/domain.test.ts`, `test/e2e/export.cjs`, `test/harness.ts`, `test/obsidian-mock.ts`.
- `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`.
