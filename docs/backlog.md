# Candidates for improvement

Candidates for the future that have not been decided yet. When starting one, write the openspec change (proposal, design, spec deltas, task list) first.
The notes of what was decided in the early interviews are in "後続の変更" of `openspec/changes/archive/2026-12-20-add-freemind-style-editing/design.md` (in Japanese).

- Stage 3 leftovers: a dark red, and opening as a map a note that was last opened as a map (icons, range formatting, and thumbnails of images and videos are done)
- A setting for the thumbnail size; making reduced copies to lighten loading
- A setting for where imported files are copied (an option that follows Obsidian's "Default location for new attachments"). Copying large files (currently the whole file is read into memory)
- Export: a PDF with selectable text (using Electron's printing), exporting everything behind folds too (looked at on 2026-12-29 and dropped by the author for now: it is possible with a second map built off-screen, but it sends large maps into the limit of 2,000 nodes), large maps (above 2,000 visible nodes the export is refused, issue 92; splitting into several pages or pictures would lift that), speed (about 20 ms per node; 300 nodes take 5 to 7 seconds), going on while the tab is behind another one (now the export waits until the map is shown again, because the browser gives no sizes in a hidden tab; the copy of the branch would have to lie outside that tab, away from the elements that the rules of Obsidian and of the theme go by, or among copies of them, which Obsidian and other plugins could take for real panes)
- The community listing: screenshots for the listing page (up to five, 1200×800) are not registered yet
- Phones and tablets (issue 38; released in 0.2.0, with `isDesktopOnly` set to `false`). Viewing by touch is in and was tried by the author on a real iPhone with a trial build (pinch, momentum, sizes for fingers, the first view, the header, the panel and the search bar on a phone). Editing by touch is in too, tried by the author on a real iPhone and iPad (the Edit button joined to undo and redo, the menu from a long press, moving a node by a long press with its label choosing the place, the buttons on an iPad, the header during a presentation). The on-screen keyboard, the Japanese input and an Apple Pencil were fine too (the author, 2026-12-27). Not checked: the rest of the iPad, and Obsidian's mobile emulation on desktop (items 30 and 33 of `docs/verification.md`). Left as they are until someone finds them wrong: 100% as the first zoom on a phone, and how a presentation is ended on a phone. Next: export and file import on mobile
- Two CSS classes for the same devices: `mind-sweeper-touch` (on the root of the map) and `mind-sweeper-mobile` (on the pane) are both put on for a tablet and a phone (`rootClasses` and `paneClasses` in `src/ui/rules/device.ts`). 0.2.0 was released with both names (they were left as they are, 2026-12-28), so merging them later changes names that snippets and themes may already use
- Undo: after a change made by a finger, offering "Undo" in the message at the bottom right for a few seconds (the two buttons at the bottom left are the first step; see `add-undo-redo-menus`). Showing the two buttons on desktop too, at the same place, if they are missed there
- For the `[[` suggestions: specifying headings, blocks and aliases, and the inputs of code, quotes and tables
- Files whose names hold characters that Obsidian cannot write in a link (`#`, `^`, `|`, `[`, `]`): chosen from the `[[` suggestions or dropped on the map from Obsidian's file list, they are written as Obsidian writes them, and the link or thumbnail may not find the file (`suggest-every-file`; a file copied in from outside gets `_` instead)
- Reading setext headings (the form with `===` or `---` on the next line) as headings
- Three things found while the pointer rules were taken apart (`restructure-4-pointer`, 2026-12-28), older than that change and left as they were. The author tried the final build and found none of them troubling (2026-12-28): not for 0.2.0, to be considered for a later update:
  - Two pointers at once (a mouse on a PC with a touch screen that is carrying a node, and a finger that lands): the press of the second takes the place of the first without ending it, so the label of the carried node stays on the map until the map is closed, a marked drop place stays marked, and the carried node stays pale until it is pressed again
- One thing found while the camera was taken apart (`restructure-5-camera`, 2026-12-28), older than that change and left as it was. The author tried the final build and did not find it troubling (2026-12-28): to be considered for a later update. (The other one, an arrow key that scrolled the view right after a jump, was fixed in 0.2.1: `stop-centering-on-key-pan`, issue 66.)
  - On a phone or a tablet, only bringing a node into view (`Viewport.reveal`) allows for the on-screen keyboard. Centering a node (a jump from the search, while the keyboard is up) uses the whole pane, so where the keyboard covers the pane without resizing it the node can end up near or behind the keyboard. Read in the code, not seen on a device
- A step of `test/compare-builds.cjs` that differs by timing: "Phone and tablet: a node held and then moved …" ended 1px apart in one of two comparisons (2026-12-27), because the view scrolls in real time while the finger passes an edge of the map. The comparison now allows for it (`REAL_TIME_STEPS`)

## Tidying of `styles.css` that was left (`restructure-6-finish`, 2026-12-28)

That change put in only what `test/compare-builds.cjs` can show to be the same: one base for the buttons of the panel, of undo and redo, of Edit, of the search bar and of the help; one rule for the size of undo, redo and Edit; a repeated `right` of the fold dot removed. No rule for a class that nothing puts on was found. What follows looks the same when read, but it shows only where no step of the interaction tests ends, so the comparison cannot tell. Either end a step there first (an open viewer, an open field of a code node, a presentation on a phone), or look in the real app.

- The two buttons of the viewer (`mind-sweeper-viewer-play`, `mind-sweeper-viewer-button`) could join the base of the buttons, the previous and next buttons could share their place, and the viewer and the help could share the rule of the backdrop: no step ends with the viewer open
- The two rules of `.mind-sweeper-root textarea.mind-sweeper-block-field` could be one, and `border: none` is written twice for that field: no step ends with it open
- `is-off` of the Edit button and of undo and redo could be one rule (no step ends with a dimmed Edit button), and so could what hides them during a presentation (no step ends with a presentation on a phone or a tablet)
- The five selectors that name the parts of Obsidian's header text during a presentation could be written as one with `:is()`: some of those parts are not in the test page
- Left as they are on purpose: rules that repeat a declaration with another strength (the monospace of code, the color of comments), the label and the checkbox, which have the same six declarations for different reasons, and the `is-editing` rules, which stand next to what they hide

## Findings of the community review (0.1.0)

Obsidian Community's automated review of release 0.1.0 (commit `e2f42ac`, 2026-12-25) completed with no errors. It gave the warnings and recommendations below. Release 0.1.1 (change `address-review-findings`) fixed the ones marked "Fixed in 0.1.1"; the rest are kept on purpose, with the reason. The review runs again on every release, and it cannot be reproduced locally (see "What is distributed" in `docs/design-notes.md`), so check this list against the review of 0.1.1 and remove what is gone.

Passed: no vulnerable dependencies; the build reproduced the release `main.js` byte for byte.

### Review of 0.1.2 (failed)

The review of release 0.1.2 (commit `1078884`, 2026-12-27) failed with one error, and the release was removed from the listing until it is resolved (issue #55). Release 0.1.1 was not reviewed, so this was the first review of its changes. The warnings and recommendations were the ones below that are marked "Kept".

| Finding | Where | What was done |
| --- | --- | --- |
| **Error:** Uses Obsidian APIs newer than the declared `minAppVersion` (`obsidianmd/no-unsupported-api`) | `src/obsidian/settings-tab.ts` (`update()`, since 1.13.0) | **Fixed in 0.1.3.** The call is guarded with `requireApiVersion("1.13.0")`, in the same function as the call (the review did not accept a check outside the timer's function). The local lint does not report it; use "Review branch" on the dashboard before a release |

### Releases

| Finding | Where | What was done |
| --- | --- | --- |
| Missing GitHub artifact attestations for release assets | `main.js`, `styles.css` | **Fixed in 0.1.1.** `.github/workflows/release.yml` attests the three files (`actions/attest`) |
| Release contains extra unsupported files | `mind-sweeper-0.1.0.zip` | **Fixed in 0.1.1.** The release carries only the three files; installing by hand uses them directly |

### Behavior

These three are notes about what the plugin does, shown to users on the listing. None is a defect.

| Finding | Where | What was done |
| --- | --- | --- |
| Vault enumeration (`vault.getMarkdownFiles`) | `src/obsidian/link-suggestions.ts:12` | **Kept.** It lists note names for the `[[` suggestions (from 0.3.1 the names of all files, `vault.getFiles`); nothing leaves the vault. From 0.1.1 "Files and network use" of both READMEs says so |
| Clipboard access | `src/ui/parts/clipboard.ts` | **Kept.** Copy, cut and paste of nodes; stated in the README |
| Local storage | `src/obsidian/plugin.ts` | **Fixed in 0.1.1.** The plugin no longer reads it (see `getLanguage()` below) |

### Source code

| Finding | Where | What was done |
| --- | --- | --- |
| Use `getLanguage()` instead of `localStorage.getItem("language")` | `src/obsidian/plugin.ts` | **Fixed in 0.1.1.** Only `getLanguage()` is used, and `minAppVersion` went from 1.5.7 to 1.8.7 |
| The settings tab does not implement `getSettingDefinitions()` (settings do not appear in the settings search on Obsidian 1.13.0 or later) | `src/obsidian/settings-tab.ts` | **Fixed in 0.1.1.** The tab provides setting definitions, and keeps `display()` for Obsidian older than 1.13.0 |
| `display` is deprecated since 1.13.0 | `src/obsidian/settings-tab.ts` | **Kept until `minAppVersion` reaches 1.13.0.** `display()` and the one call that redraws it serve Obsidian older than 1.13.0, where nothing else exists. The review may keep reporting it |
| Uses `document.createElement` instead of Obsidian's `createEl` helpers (61 places; 59 in the review of 0.2.2) | `src/ui/**`, `src/obsidian/chrome.ts` | **Kept** (the author, 2026-12-30, issue #97: put off, after first choosing to fix it in 0.3.0). People who use the plugin do not see the warning, what it is for (pop-out windows) is already met, and rewriting 59 places of the screen risks more than it gives. To be done when the review turns the warning into an error, or as a small release of its own. The way chosen for then: call Obsidian's helpers on elements (`el.createEl`, `createDiv`, `createSpan`, `createSvg`) and give the test harness a stand-in for them; not a function of our own by the same name (the rule of the review, `prefer-create-el`, does not report inside a function named like a helper, but that only hides the finding and could be reported again). Check first in the real Obsidian: in which document a helper creates an element in a pop-out window, and the time on a map of about 8,000 nodes (a node is eight elements). Earlier: **Kept in 0.1.1; a candidate for 0.1.2, as a change of its own** (the author, 2026-12-27: fix it if it can be fixed, but not in 0.1.1). The `ui` layer must not depend on Obsidian (spec `architecture`), and its interaction tests run in a plain browser where `createEl` does not exist. What the recommendation is for, working in pop-out windows, is already met: elements are created in the pane's own document (`ownerDocument`). Before starting: find out in which window's document Obsidian's `createEl` creates an element (if it is the main window's, pop-out windows could get worse), and agree with the author how the rule of the `ui` layer changes. The ways are giving the test harness the helpers, or one small element helper in `src/ui/widgets/dom.ts` that every part uses (which uses Obsidian's helper when there is one) |
| Avoid `globalThis`; use `window` or `activeWindow` | `src/ui/stage.ts` | **Fixed in 0.1.1.** It was only in a type; the type is now written with `typeof window` |
| `keyCode` is deprecated | `src/ui/widgets/text-field.ts:9` | **Kept.** It is how the Enter that confirms Japanese input is told apart (reason on that line) |
| `execCommand` is deprecated | `src/ui/widgets/text-field.ts:17`, `:23` | **Kept.** It keeps the text field's own undo working (reason on those lines) |

### CSS

The review of 0.2.2 listed 73 warnings. The author decided on 2026-12-30 (issue #97) to remove the five that come from three CSS features (`multicolumn`, `css-clip-path`, `:has`), and to keep `all` and `!important` as below and the 59 of `createElement` as above. `npm run check:structure` refuses the three CSS features from then on.

The CSS checks assume Obsidian 1.4.5; `minAppVersion` is 1.8.7 from 0.1.1.

| Finding | Where | What was done |
| --- | --- | --- |
| `css-masks` only partially supported | `styles.css` (the fade at the bottom of a cut-off code, quote or table node) | **Kept.** Both `-webkit-mask-image` and `mask-image` are written, so older Chromium is covered |
| `multicolumn` only partially supported (3 in the review of 0.2.2) | `styles.css` (the two columns of the help) | **Fixed in 0.3.0** (issue #97). The help fills two column boxes itself (`helpColumns` in `src/ui/rules/help.ts`) |
| `css-clip-path` only partially supported | `styles.css` (the shadow of the "Edit" box on phones and tablets) | **Fixed in 0.3.0** (issue #97). The box is a frame that cuts the shadow off, and the button is what is drawn |
| Avoid `:has` | `styles.css` (the panel under the search bar on a phone) | **Fixed in 0.3.0** (issue #97). The root of the map carries `is-searching` while the bar shows |
| Avoid `!important` | `styles.css` (four places, all in presentation mode) | **Kept** (the author, 2026-12-27). They hide Obsidian's own panes, header parts and window buttons and make the remaining pane fill the window. One overrides a value Obsidian sets inline (`flex-grow` of split panes), which only `!important` can do; the others would need a check of every theme to replace. Changing them needs the real Obsidian |
| Unexpected property `all` | `styles.css` (seven places then; five since the buttons share a base) | **Kept** (the author, 2026-12-27). `all: unset` cancels the theme's decoration of headings, buttons and inputs inside the map. Replacing it means listing the properties to reset, which is longer and can miss what a theme adds |
