# Candidates for improvement

Candidates for the future that have not been decided yet. When starting one, write the openspec change (proposal, design, spec deltas, task list) first.
The notes of what was decided in the early interviews are in "後続の変更" of `openspec/changes/archive/2026-12-20-add-freemind-style-editing/design.md` (in Japanese).

- Stage 3 leftovers: a dark red, and opening as a map a note that was last opened as a map (icons, range formatting, and thumbnails of images and videos are done)
- A setting for the thumbnail size; making reduced copies to lighten loading
- A setting for where imported files are copied (an option that follows Obsidian's "Default location for new attachments"). Copying large files (currently the whole file is read into memory)
- Export: a PDF with selectable text (using Electron's printing), an option to export everything behind folds too, a setting for the destination folder, speed on large maps (300 nodes take 7 seconds)
- Getting listed among the community plugins: `versions.json`, the first release, the submission
- Tablets: viewing and presenting a map on an iPad (the first release is desktop only, `isDesktopOnly: true`). Needs checking in the real mobile app, and touch operation (pinch zoom, dragging by long press)
- For the `[[` suggestions: specifying headings, blocks and aliases, and the inputs of code, quotes and tables
- Reading setext headings (the form with `===` or `---` on the next line) as headings

## Findings of the community review (0.1.0)

Obsidian Community's automated review of release 0.1.0 (commit `e2f42ac`, 2026-12-25) completed with no errors. It gave the warnings and recommendations below. Nothing here blocks publishing. "Verdict" is the AI's reading of the code and has not been decided by the author; "Fix" items still start with an openspec change.

Passed: no vulnerable dependencies; the build reproduced the release `main.js` byte for byte.

### Releases

| Finding | Where | Verdict |
| --- | --- | --- |
| Missing GitHub artifact attestations for release assets | `main.js`, `styles.css` | **Fix (small).** Add an attestation step (`actions/attest-build-provenance`) to `.github/workflows/release.yml`; it needs the permissions `id-token: write` and `attestations: write`. Applies from the next release |
| Release contains extra unsupported files | `mind-sweeper-0.1.0.zip` | **Keep.** The zip is for installing by hand, which both READMEs describe. Obsidian ignores it. Reconsider once the plugin is in the list and the README's "Installation" no longer needs it |

### Behavior

These three are notes about what the plugin does, shown to users on the listing. None is a defect.

| Finding | Where | Verdict |
| --- | --- | --- |
| Vault enumeration (`vault.getMarkdownFiles`) | `src/obsidian/link-suggestions.ts:13` | **Keep.** It lists note names for the `[[` suggestions; nothing leaves the vault. Consider one sentence about it in "Files and network use" of both READMEs |
| Clipboard access | `src/ui/parts/clipboard.ts` | **Keep.** Copy, cut and paste of nodes; already stated in the README |
| Local storage | `src/obsidian/plugin.ts:158` | Goes away with the `getLanguage()` item below. The plugin stores nothing there; it only reads Obsidian's own `language` entry |

### Source code

| Finding | Where | Verdict |
| --- | --- | --- |
| Use `getLanguage()` instead of `localStorage.getItem("language")` | `src/obsidian/plugin.ts:158` | **Needs a decision.** The code already calls `getLanguage()` when it exists and reads local storage only on older Obsidian. `getLanguage()` exists since Obsidian 1.8.7 and `minAppVersion` is 1.5.7, so removing the fallback means either raising `minAppVersion` to 1.8.7 (and the entry in `versions.json`) or showing English on Obsidian older than 1.8.7 when the setting is "Follow Obsidian" |
| The settings tab does not implement `getSettingDefinitions()` (settings do not appear in the settings search on Obsidian 1.13.0 or later); `display` is deprecated since 1.13.0 | `src/obsidian/settings-tab.ts:18`, `:64` | **Fix later.** One of the four lint warnings left on purpose: the declarative settings API needs Obsidian 1.13.0. Do it when `minAppVersion` can be raised that far, or implement both if the API allows it (not looked into) |
| Uses `document.createElement` instead of Obsidian's `createEl` helpers (61 places) | `src/ui/**`, `src/obsidian/view.ts:102` | **Needs a decision.** The `ui` layer must not depend on Obsidian (spec `architecture`), and its interaction tests run in a plain browser where `createEl` does not exist. Following the finding means either giving the test harness the helpers, or one small element helper in `src/ui/dom.ts` that every part uses. The elements are created in the pane's own document (`ownerDocument`), so pop-out windows already work |
| Avoid `globalThis`; use `window` or `activeWindow` | `src/ui/stage.ts:78` | **Fix (trivial).** It is only in a type (`Window & typeof globalThis`); no value named `globalThis` is used. Rewriting the type removes the finding |
| `keyCode` is deprecated | `src/ui/text-field.ts:9` | **Keep.** Left on purpose: it is how the Enter that confirms Japanese input is told apart (reason on that line) |
| `execCommand` is deprecated | `src/ui/text-field.ts:17`, `:23` | **Keep.** Left on purpose: it keeps the text field's own undo working (reason on those lines) |

### CSS

The CSS checks assume Obsidian 1.4.5; `minAppVersion` is 1.5.7. Whether 1.5.7's Chromium fully supports the two features has not been checked.

| Finding | Where | Verdict |
| --- | --- | --- |
| `css-masks` only partially supported | `styles.css:341`, `:342` | **Keep, check once.** The fade at the bottom of a cut-off code, quote or table node. Both `-webkit-mask-image` and `mask-image` are written, so older Chromium is covered |
| `multicolumn` only partially supported | `styles.css:1209`, `:1210`, `:1215` | **Keep, check once.** The two columns of the shortcut help. Without support it falls back to one column |
| Avoid `!important` | `styles.css:1264`, `:1281`, `:1288`, `:1333` | **Needs a look.** All four are in presentation mode, where Obsidian's own panes, header parts and window buttons are hidden and the remaining pane is made to fill the window. They override Obsidian's own rules (some set inline), so more specific selectors may not be enough |
| Unexpected property `all` | `styles.css:282`, `:748`, `:884`, `:914`, `:1049`, `:1101`, `:1183` | **Needs a look.** `all: unset` cancels the theme's decoration of headings, buttons and inputs inside the map. Replacing it means listing the properties to reset, which is longer and can miss what a theme adds |
