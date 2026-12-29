# Proposal

## Why

Images and videos brought in from outside the vault are always copied into the same folder as the note (issue 85). A folder that holds a map fills up with pictures, and keeping them in a subfolder such as `assets/` means moving every file by hand after it was pasted.

## What Changes

- A new setting, "Location for imported images and videos", with three choices:
  - "Same folder as the note" (default; as before)
  - "The assets folder beside the note" (the folder `assets` in the note's folder, created when missing)
  - "Obsidian's attachment folder" (the place Obsidian's own setting "Default location for new attachments" names)
- Only images, gifs and videos follow the setting. Every other file (PDF, spreadsheets and so on) is copied into the same folder as the note, as before.
- Files that are already in the vault are still not copied, wherever they are.
- Naming (the number added to a duplicate name, the name of a pasted screenshot), the form of the link and the "Copied: " message are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `file-import`: "Import outside files" and "Names of copied files" (the folder is no longer always the note's), "Bring files in while editing" and "Undo an import" (their wording names the folder), and a new requirement "Where images and videos are saved".

## Impact

- `src/domain/names.ts` (`importFolder`, the choices), `src/obsidian/file-import.ts`, `src/obsidian/stored-data.ts`, `src/obsidian/settings-tab.ts`, `src/obsidian/host.ts`, `src/ui/rules/i18n.ts`.
- `test/domain.test.ts`, `test/e2e/media.cjs`, `test/harness.ts`.
- `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`.
