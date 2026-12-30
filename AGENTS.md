# Mind Sweeper (Obsidian plugin)

An Obsidian plugin that shows and edits a Markdown note as a left-to-right mind map whose nodes are headings, list items and lines of text.
Edits on the map are written straight back to the `.md` file.

Keep this file small. Do not add specs, design reasons or history here; write them in the places below.

## Where things are

| What you want to know | Place |
| --- | --- |
| Rules of behavior (the source of truth for the specs) | `openspec/specs/` (per feature) |
| Records of changes (proposals, designs, spec deltas) | `openspec/changes/archive/` (older ones are in Japanese) |
| Why it was built this way, what was tried and dropped, the source layout | `docs/design-notes.md` |
| What was checked, and what to check, in the real Obsidian | `docs/verification.md` |
| Candidates for the future | `docs/backlog.md` |
| The manual for users | `README.md` (English), `README.ja.md` (Japanese) |

## Working rules

- Every change starts with an openspec change (proposal, design, spec deltas, task list), written first and corrected whenever a rule changes during implementation. Do not write it all after the implementation. When done, archive it so that it is reflected in `openspec/specs/`.
- Rules in `openspec/specs/`, and values that `docs/design-notes.md` says "the author" decided, must be confirmed with the author before they are changed.
- Before changing code, read the section of `docs/design-notes.md` for the part you touch (it lists pitfalls found in the real app). When a new design reason arises, add it there.
- When usage changes, update `README.md` and `README.ja.md` together. The README is a manual for people who have just started using Obsidian, so it holds no fine-grained rules or internals (`openspec/specs/documentation`).
- Documents, specs, comments, commit messages and pull requests are written in English. An openspec change in progress may be written in Japanese, but its spec deltas are translated into English before it is archived, so `openspec/specs/` stays in English (`openspec/config.yaml`).
- Add points that only the real Obsidian can tell to `docs/verification.md`.
- The source has four layers. The layer rules (dependency direction, where outside things are touched, imports between parts and between the three zones of `ui`, 500 lines per file) and the prefix of CSS classes and variables (`mind-sweeper-`) are checked by `npm run check:structure`, with no exceptions. The rules are in the spec `architecture`, and the reasons for the division in "Source layout" of `docs/design-notes.md`.
- When something is added to the build, or its version is raised, update `THIRD-PARTY-NOTICES.md` (name, copyright notice, full license text; copy the text from the original file).
- Lint: zero errors, and at most the three warnings left on purpose. Warnings cannot be turned off with line comments (the official configuration does not allow it). Do not use `keyCode`, `execCommand` or `innerHTML` in new places.
- When adding or changing a rule in `src/domain/` or a command in `src/editor/`, add unit tests too. When changing a rule in `src/ui/rules/`, add unit tests too; when changing behavior in `src/ui/`, add interaction tests too. When adding or changing a key, update the key table (`src/ui/rules/keymap.ts`).
- When adding an operation or putting one in one more place (a key, a menu, a button, an Obsidian command), add it to the catalog `src/ui/rules/commands.ts` and its name to a list (`keymap.ts`, `surfaces.ts` or `device.ts` in `src/ui/rules/`); do not write its wording, icon or conditions anywhere else. The steps are in "Source layout" of `docs/design-notes.md`.
- In `src/ui/`, only the coordinator and `parts/commands.ts` may change the note, the selection or the folds; every other part reads `stage.editor` and asks through `CommandsPort` (the input field part alone also hands over what is typed, through `InputSession`).
- Make an element with Obsidian's helper on the node it goes into (`parent.createDiv(…)`), never with `createElement`; the test harness has stand-ins (`test/obsidian-dom.ts`).
- When something is to differ between desktop, a tablet and a phone, add an entry to the table `src/ui/rules/device.ts` and read it; do not compare the kind of device anywhere else.
- What the pointer does (mouse or touch) is a rule in `src/ui/rules/pointer.ts`. Computations of the view, and what stops its automatic motions (`STOPS`), are in `src/ui/rules/camera.ts`. The parts only carry them out.
- Before committing, pushing or posting (files, commit messages, pull request titles and descriptions, comments), an AI assistant reviews the text for personal information that the shape rules of `npm run check:privacy` cannot find, such as a real name in a sentence or in a screenshot. People without an AI skip this; the shape rules are the gate (`openspec/specs/privacy-checks`).
- When adding or changing wording, update both tables (`en` and `ja`) in `src/ui/rules/i18n.ts`.

## Commands

```sh
npm install
npm run build      # type check + output of main.js
npm run dev        # watch build
npm run lint       # Obsidian's official rules; zero errors, at most 3 warnings
npm run check:structure  # source layout rules (layers, dependency direction, imports between parts, 500 lines per file, CSS prefix)
npm run check:versions   # the version is the same in manifest.json and package.json, and versions.json has its entry
npm run check:privacy    # shapes of personal information and secrets in the tracked files (email addresses, home folder paths, phone numbers, keys)
npm run test:unit  # tests without a screen (Markdown, tree, drop targets, selection, search, editing commands, key table, command catalog and menus; includes random tests)
npm run test:e2e   # interaction tests in a browser; needs `npx playwright install chromium` the first time
npm run test:e2e -- --only search,panel  # only these areas (test/e2e/<area>.cjs)
node test/compare-builds.cjs <git ref>   # what the pages show (text, places, computed styles) after every step of the interaction tests, compared with that version of src/ and styles.css; for a change that must keep behavior (about 20 minutes; --only as above)
```

- After a change, pass `npm run lint`, `npm run build`, `npm run check:structure` and both test suites. Always run `npm run lint` before committing (the git hooks that `npm install` turns on run only the privacy check, on the staged files and the commit message).
- On pull requests, GitHub Actions (`.github/workflows/test.yml`) runs the same things (the privacy check is in `privacy.yml`, which also reads the pull request's commit messages, title and description) and keeps the three built files as the artifact `mind-sweeper`.
- Release: raise `version` in `manifest.json` and `package.json` by hand, add the entry to `versions.json` (`npm run check:versions` tells when one is missing) and commit, then push a tag with the same number (like `0.2.0`, without `v`); `.github/workflows/release.yml` creates the release (with generated notes). Or create the release with that tag on GitHub by hand, with "Generate release notes"; the workflow then attaches the files.
- Checking with real notes: `npx esbuild test/roundtrip-files.ts --bundle --platform=node --outfile=test/.out/roundtrip-files.cjs && node test/.out/roundtrip-files.cjs <vault folder>` shows whether every file round-trips unchanged.
- The openspec tool: `npx -y @fission-ai/openspec@latest` (`validate <change name> --strict`, `archive <change name> -y`).

## Layout

- `src/domain/` — Rules of Markdown and the tree (parsing and writing back, tree operations, layout, drop targets, selection, search). Uses neither the screen nor Obsidian
- `src/editor/` — The owner of the state of the open note (document, selection, undo history) and the commands that change the tree. This is the only path that changes the tree. Uses neither the screen nor Obsidian
- `src/ui/` — Screen and interaction. The coordinator (`mind-map.ts`) creates and connects the parts (`parts/`). Parts do not import each other and receive what they need through port types (`ports/`). What decides without the screen (commands, keys, wording, tables) is in `rules/`, small screen tools that know nothing of the map in `widgets/`. What keys, menus, the header, the map's buttons and Obsidian commands start on the map are commands of one catalog (`rules/commands.ts`); keys are in one table (`rules/keymap.ts`), menus and buttons are lists of commands. Does not import `obsidian`
- `src/obsidian/` — The connection to Obsidian (plugin, view, settings, stored data, menus, presentation screen, file import, saving exports). Only this layer may import `obsidian` and `electron`. The entry point is `src/main.ts`
- `styles.css` — The look. Colors and font sizes use Obsidian's theme variables
- `test/` — Unit tests, interaction tests in a browser, checks with real notes
- `openspec/`, `docs/` — As in the table above

The role of each file is in "Source layout" of `docs/design-notes.md`.
