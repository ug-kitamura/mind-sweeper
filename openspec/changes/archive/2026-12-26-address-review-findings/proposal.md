## Why

Mind Sweeper 0.1.0 is now in Obsidian's list of community plugins. The automated review of 0.1.0 passed with no errors but left warnings and recommendations (`docs/backlog.md`, "Findings of the community review (0.1.0)"), and both READMEs still say the plugin is not in the list. Release 0.1.1 addresses the findings that can be fixed without changing how the map behaves, and updates the installation steps.

## What Changes

- **Installation in the READMEs**: installing from Obsidian's community plugin list comes first; placing the files by hand becomes the alternative, and now uses the three release files instead of a zip.
- **Release assets**: the release no longer carries `mind-sweeper-<version>.zip` (finding "Release contains extra unsupported files"). `main.js`, `manifest.json` and `styles.css` get GitHub artifact attestations (finding "Missing GitHub artifact attestations").
- **Language**: Obsidian's language is read only with Obsidian's `getLanguage()`. The fallback that read `localStorage` is removed (findings "Use `getLanguage()`" and "Local storage"). **BREAKING** for old apps: `minAppVersion` goes from 1.5.7 to 1.8.7, the first Obsidian that has `getLanguage()`. Users of older Obsidian keep getting 0.1.0 through `versions.json`.
- **Settings search**: the settings tab also provides its settings as setting definitions (`getSettingDefinitions()`), so they appear in the settings search of Obsidian 1.13.0 or later. The earlier way (`display()`) stays for Obsidian older than 1.13.0. Both show the same settings.
- **`globalThis`**: the one type that names it is rewritten.
- **Files and network use**: the READMEs say that note names are listed for the `[[` suggestions (finding "Vault enumeration").
- **Lint**: three warnings are left on purpose instead of four (the settings one is fixed).
- **Version**: 0.1.1 in `manifest.json`, `package.json` and `versions.json`.
- Findings kept as they are, with the reasons recorded in `docs/backlog.md`: `createElement` (61 places), `!important`, `all: unset`, `keyCode`, `execCommand`, CSS masks and multi-column layout.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `distribution`: release assets (no zip, attestations), the minimum Obsidian version, the number of lint warnings left on purpose.
- `documentation`: installation from the community plugin list; "Files and network use" mentions listing note names.
- `obsidian-integration`: how Obsidian's language is read; settings appear in Obsidian's settings search.

## Impact

- `src/obsidian/plugin.ts`, `src/obsidian/settings-tab.ts`, `src/ui/stage.ts`
- `manifest.json`, `package.json`, `package-lock.json`, `versions.json`
- `.github/workflows/release.yml`
- `README.md`, `README.ja.md`, `AGENTS.md`, `docs/backlog.md`, `docs/design-notes.md`, `docs/verification.md`
- The map itself behaves as before. The settings screen looks the same on Obsidian older than 1.13.0 and is drawn by Obsidian from the definitions on 1.13.0 or later.
