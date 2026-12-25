## Context

The author decided the following on 2026-12-25: English for all files, comments and text inside pictures; an English `README.md` with a linked Japanese version; a language setting (done in `add-language-setting`); desktop only for the first release; a retaken screenshot with a somewhat larger map and a moderate margin. Code comments and test names were translated in an earlier pull request without an openspec change, because they change neither behavior nor rules.

## Goals / Non-Goals

**Goals:**

- Everything a visitor of the public repository reads first is in English.
- The Japanese manual remains for Japanese users and stays in step with the English one.
- The manifest meets the rules of the community listing.

**Non-Goals:**

- Translating `openspec/changes/archive/`. It is a dated record, and the conversations it quotes were in Japanese.
- Translating the Japanese sample notes in the tests. They test Japanese handling (full-width wrapping, IME input, addresses followed by Japanese text).
- `versions.json`, the first release and making the repository public. They are separate steps.
- Mobile support.

## Decisions

- **Specs are translated in place, not through deltas.** A translation changes no rule. Requirement and scenario counts are kept identical (checked by counting the headings before and after). Requirement names are translated, so references between specs use the English names. Deltas in this change (written after the translation) are in English.
- **Two README files with fixed names.** `README.md` (English) is what GitHub and the community listing show. `README.ja.md` has the same sections in the same order. A change in usage updates both in the same change; this is a rule in the spec `documentation`, because two manuals drift apart otherwise.
- **Two screenshots.** `assets/screenshot.png` (English sample note, used by `README.md`) and `assets/screenshot.ja.png` (the Japanese sample note, used by `README.ja.md`). Both are taken from the test harness, the map area only, 960 CSS pixels wide at twice the pixel density, with the map at 115% so that it fills most of the frame and keeps a moderate margin.
- **Network wording.** `resolveMedia` in `src/obsidian/view.ts` hands an `http(s)` embed address to the image or video element as it is, so the app loads it. Saying "no network access at all" would be wrong. The feature stays (notes with web images should show them); the README says exactly what happens.
- **Desktop only.** The plugin has only been checked on desktop, and touch operation is not implemented. `isDesktopOnly: true` keeps it from being installed where it has not been tried. The Electron and Node code stays enclosed in `Platform.isDesktopApp`, so the restriction can be lifted later by changing the manifest and adding touch support.
- **Manifest description.** "Edit notes as a mind map. Headings, lists and text become nodes, and every change is written straight back to the Markdown file." It starts with an action, ends with a period, does not contain "Obsidian" or "plugin", and is far below the 250-character limit of the guidelines (and below 200, in case the submission form is stricter).
- **Strict validation of specs.** `openspec validate --specs --strict` reports warnings for requirement texts over 500 characters. The Japanese texts had fewer characters for the same content, so more specs now show this warning (there are no errors). Splitting requirements to silence it would change the structure of the specs for no gain in this change, so it is left as it is.

## Risks / Trade-offs

- The English and Japanese READMEs can drift apart → the rule in `documentation` requires updating both in the same change.
- A translation can shift the meaning of a rule → requirement and scenario counts are compared, and the tests (which did not change) still define the behavior.
- The archive keeps Japanese requirement names that no longer match the specs → accepted; the archive is a record, not a source of truth.
