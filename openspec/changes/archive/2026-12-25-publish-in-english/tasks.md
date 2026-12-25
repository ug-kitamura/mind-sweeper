## 1. Specs and development documents

- [x] 1.1 Translate the 15 specs under `openspec/specs/` (same number of requirements and scenarios)
- [x] 1.2 Translate `docs/design-notes.md`, `docs/verification.md` and `docs/backlog.md`
- [x] 1.3 Translate `AGENTS.md`

## 2. Manual

- [x] 2.1 Move the Japanese manual to `README.ja.md` and its picture to `assets/screenshot.ja.png`
- [x] 2.2 Write the English `README.md`, with links between the two at the top
- [x] 2.3 State the network use and "desktop only" in both
- [x] 2.4 Retake `assets/screenshot.png` (English sample note) and `assets/screenshot.ja.png` (Japanese sample note) with a larger map

## 3. Manifest

- [x] 3.1 English `description`, `isDesktopOnly: true`
- [x] 3.2 Turn the description format check of the lint back on
- [x] 3.3 Add viewing and presenting on a tablet to `docs/backlog.md`

## 4. Checks

- [x] 4.1 `npm run lint`, `npm run build`, `npm run check:structure`, `npm run check:licenses`, `npm run test:unit`, `npm run test:e2e`
- [x] 4.2 The built `main.js` is identical to the one built from `main`
