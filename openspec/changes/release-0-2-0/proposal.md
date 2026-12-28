## Why

Everything planned for 0.2.0 is on `main`: touch operation for phones and tablets (issue 38), the two caches, undo and redo from menus and buttons, the button that opens a note as a map, and the second restructuring. The author checked the last build on a PC, an iPhone and an iPad (2026-12-28) and asked for the release. Until now the plugin said it was desktop only, so Obsidian's mobile app did not offer it.

## What Changes

- `isDesktopOnly` in `manifest.json` becomes `false`, so the plugin can be installed in Obsidian's mobile app. No code changes: what uses Electron and Node already runs on desktop only.
- The version is raised to 0.2.0 (`manifest.json`, `package.json`, `package-lock.json`, `versions.json`; `minAppVersion` stays 1.8.7).
- The spec no longer ties the manifest to "desktop only", and the README rule about earlier versions no longer depends on that flag.
- `docs/backlog.md` records that the author saw the five older behaviors found during the restructuring and that none is fixed for 0.2.0.

## Impact

- Specs: `distribution` (requirement "Manifest for the community listing"), `documentation` (requirement "The README states where the plugin works").
- Files: `manifest.json`, `package.json`, `package-lock.json`, `versions.json`, `docs/backlog.md`, `docs/design-notes.md`, `docs/verification.md`. No source file and no README text changes (the README already says that phones and tablets work from 0.2.0).
- Tests: none added. The trial builds that the author used on the iPhone and the iPad were the same code with `isDesktopOnly` set to `false`.
