## Context

The community review runs on every release. Its findings for 0.1.0 and a first verdict for each are in `docs/backlog.md`. The review cannot be reproduced locally: `npm run lint` uses the same official plugin (`eslint-plugin-obsidianmd` 0.6.0) but honors `minAppVersion` and type information, and reports none of the `createElement`, `globalThis` or `getLanguage` findings. Whether a finding is gone is therefore known only after the next release is reviewed.

## Goals / Non-Goals

- Goal: fix the findings whose fix is small, safe and useful to users, and record why the others stay.
- Goal: the README tells a new user to install from the community plugin list.
- Non-goal: clearing every finding. Some point at deliberate choices (see "Findings kept").
- Non-goal: any change to how the map looks or behaves.

## Decisions

- **`minAppVersion` 1.8.7, no fallback for the language.** `getLanguage()` exists since Obsidian 1.8.7. Keeping `minAppVersion` at 1.5.7 would mean either keeping the `localStorage` read (the finding stays, and the listing keeps the "Local storage" note) or showing English on older Obsidian when the setting is "Follow Obsidian". Raising the minimum is the simple way: `versions.json` keeps `"0.1.0": "1.5.7"`, so Obsidian offers 0.1.0 to older apps. Obsidian 1.8.7 is from early 2025.
- **Both ways of drawing the settings ("Path B" of Obsidian's migration guide).** On Obsidian 1.13.0 or later Obsidian calls `getSettingDefinitions()` and never calls `display()`; on older versions only `display()` exists. Raising `minAppVersion` to 1.13.0 just for this would cut off too many apps. To keep the two in step, the settings are described once (a list of rows: key, name, description, kind of control, choices or range), and both `display()` and `getSettingDefinitions()` are built from that list. Values are written through one function that normalizes them (clamping numbers, unknown choices back to the default) and saves.
- **`getControlValue` / `setControlValue` are overridden.** Obsidian's default reads and writes `this.plugin.settings`; this plugin keeps its values in `StoredData` and must apply a changed value to the open maps (`saveSettings()`).
- **Out-of-range numbers are clamped silently, as before.** The number control gets `min` and `max`, and the value is clamped again when written. No new wording is needed.
- **After the language changes, the tab is redrawn** with `update()` on the declarative path and `display()` on the old path.
- **`Window & typeof window`** replaces `Window & typeof globalThis` in `Stage.win`. It is the same type (callers use constructors such as `ResizeObserver` and `Event` of that window).
- **No zip in the release.** The zip existed for installing by hand before the plugin was listed. Now the list is the main way, and the three files can be downloaded one by one. Obsidian itself only reads the three files.
- **Attestations with `actions/attest@v4`** (GitHub's own action; `subject-path` lists the three files), placed after the tests and before the release is created or the files are attached. It needs the permissions `id-token: write` and `attestations: write`. Public repositories can use it on the free plan.
- **Three lint warnings** (`--max-warnings 3`): `keyCode` and two `execCommand`. Calling `this.display()` inside the old path is not reported while `minAppVersion` is below 1.13.0.

## Findings kept

- **`createElement` instead of `createEl` (61 places).** The `ui` layer must not depend on Obsidian (spec `architecture`) and its interaction tests run in a plain browser. The purpose of the recommendation, working in pop-out windows, is already met: elements are created in the pane's own document.
- **`!important` (4 places).** All in presentation mode, where Obsidian's own panes and buttons are hidden; one of them overrides a value Obsidian sets inline (`flex-grow` of split panes).
- **`all: unset` (7 places).** Cancels what themes add to headings, buttons and inputs inside the map. Listing properties one by one would miss what a theme adds.
- **`keyCode`, `execCommand`.** Needed for Japanese input and for the text field's own undo.
- **CSS masks, multi-column layout.** Both prefixed and unprefixed forms are written, and the help falls back to one column.

## Risks / Trade-offs

- The declarative settings cannot be tried in the cloud (the test harness has no Obsidian). They are checked in the real Obsidian (1.13.0 or later) before the release, and the points are added to `docs/verification.md`.
- The attestation step first runs on the 0.1.1 tag. If it fails, no release is created (the step is before the release step), and the workflow can be fixed and the tag pushed again.
- Users on Obsidian older than 1.8.7 stay on 0.1.0.
