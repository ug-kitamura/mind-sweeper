## 1. Source

- [ ] 1.1 `src/obsidian/plugin.ts`: read Obsidian's language with `getLanguage()` only
- [ ] 1.2 `src/ui/stage.ts`: rewrite the type of `win` without `globalThis`
- [ ] 1.3 `src/obsidian/settings-tab.ts`: describe the settings once; build `display()` and `getSettingDefinitions()` from it; override `getControlValue` and `setControlValue`

## 2. Versions and release

- [ ] 2.1 `manifest.json`: `version` 0.1.1, `minAppVersion` 1.8.7; `package.json` and `package-lock.json`: 0.1.1; `versions.json`: add `"0.1.1": "1.8.7"`
- [ ] 2.2 `.github/workflows/release.yml`: no zip; attest the three files; permissions
- [ ] 2.3 `package.json`: `--max-warnings 3`

## 3. Documents

- [ ] 3.1 `README.md`, `README.ja.md`: installation from the community plugin list, then by hand with the three files; note names in "Files and network use"
- [ ] 3.2 `AGENTS.md`: three warnings
- [ ] 3.3 `docs/design-notes.md`: lint warnings, settings drawn two ways, language
- [ ] 3.4 `docs/backlog.md`: mark what 0.1.1 fixed and what is kept; remove the done "getting listed" item
- [ ] 3.5 `docs/verification.md`: what to check in the real Obsidian (settings on 1.13.0 or later, the settings search, language follows Obsidian)

## 4. Checks

- [ ] 4.1 `npm run lint` (zero errors, three warnings), `npm run build`, `npm run check:structure`, `npm run check:versions`, `npm run check:privacy`, `npm run check:licenses`
- [ ] 4.2 `npm run test:unit`, `npm run test:e2e`
- [ ] 4.3 `openspec validate address-review-findings --strict`
