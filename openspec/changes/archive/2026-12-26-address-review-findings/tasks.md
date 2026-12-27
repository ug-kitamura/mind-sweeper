## 1. Source

- [x] 1.1 `src/obsidian/plugin.ts`: read Obsidian's language with `getLanguage()` only
- [x] 1.2 `src/ui/stage.ts`: rewrite the type of `win` without `globalThis`
- [x] 1.3 `src/obsidian/settings-tab.ts`: describe the settings once; build `display()` and `getSettingDefinitions()` from it; override `getControlValue` and `setControlValue`

## 2. Versions and release

- [x] 2.1 `manifest.json`: `version` 0.1.1, `minAppVersion` 1.8.7; `package.json` and `package-lock.json`: 0.1.1; `versions.json`: add `"0.1.1": "1.8.7"`
- [x] 2.2 `.github/workflows/release.yml`: no zip; attest the three files; permissions
- [x] 2.3 `package.json`: `--max-warnings 3`

## 3. Documents

- [x] 3.1 `README.md`, `README.ja.md`: installation from the community plugin list, then by hand with the three files; note names in "Files and network use"
- [x] 3.2 `AGENTS.md`: three warnings
- [x] 3.3 `docs/design-notes.md`: lint warnings, settings drawn two ways, language
- [x] 3.4 `docs/backlog.md`: mark what 0.1.1 fixed and what is kept; remove the done "getting listed" item
- [x] 3.5 `docs/verification.md`: what to check in the real Obsidian (settings on 1.13.0 or later, the settings search, language follows Obsidian)

## 4. Checks

- [x] 4.1 `npm run lint` (zero errors, three warnings), `npm run build`, `npm run check:structure`, `npm run check:versions`, `npm run check:privacy`, `npm run check:licenses`
- [x] 4.2 `npm run test:unit`, `npm run test:e2e`
- [x] 4.3 `openspec validate address-review-findings --strict`
- [x] 4.4 The settings tab in the real Obsidian 1.16.2 (the search, saving each kind of control, a number outside the range, changing the language); two things found there were fixed (the "Language" row staying in the previous language) or written into the spec (Obsidian's own message for a number outside the range)
