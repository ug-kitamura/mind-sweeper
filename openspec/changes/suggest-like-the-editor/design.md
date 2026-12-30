# Design

## Decisions

- **Obsidian's editor is the model for the look** (a picture the author sent). Sizes and colors come from the theme: the name in `--font-ui-medium` and `--text-normal`, the folder in `--font-ui-smaller` and `--text-muted`, the chosen row in `--background-modifier-hover`. The folder ends with `/`; a file at the top of the vault has no second line.
- **The width is fixed** (500px, at most the pane less its margins), not the width of the longest name, so there is room at the right and the list does not change its width while typing.
- **About five at once.** "At most five" of the author is read as five in sight, because the same message asks for a scroll bar and for the whole vault after the near files. The height limit is that of five rows of one name line and one folder line; when names wrap, fewer are in sight. Where there is less room beside the line being typed, the list is lower still, as before.
- **The extension as a label** at the top right, gray, with the theme variables of the file explorer (`--nav-tag-size`, `--nav-tag-weight`, `--nav-tag-color`) and fallbacks. It never wraps and never shrinks, and stays on the first line of a long name. Gray and not the accent color: on the map the accent color marks what is being edited or selected. (Three forms were shown to the author: gray, accent color, and the extension in the name.)
- **The order is a nearness**, one number per file, in `src/domain/link-targets.ts`: 0 the open note, 1 the same folder, 2 below it, 3 used recently, 4 the rest. Within 3 the last used comes first, elsewhere the names are in alphabetical order (numbers by value, `2` before `10`). A file belongs to the first group that fits.
- **A note at the top of the vault has no group 2.** Everything is below it, so the group would swallow the recent files and say nothing.
- **The files shown in the file explorer are not a group of their own.** The author first asked for it if it could be had, then found it not worth its risk (2026-12-31): what the explorer shows is not public API, so an update of Obsidian could end it without a word.
- **At most 200 suggestions.** Nobody scrolls further, typing narrows the list, and the rows are built at every key. The first 200 are picked without sorting the whole vault (comparing names by language is slow for tens of thousands).
- **The text to insert is made when a suggestion is chosen**, not for all 200.
- **Choosing with the mouse**: moving the mouse over a row chooses it (as in Obsidian), so there is never one row colored by the mouse and another by the keys. A list that scrolls under a mouse that stands still does not change the choice. `↑` `↓` change the mark on the rows that are there, without building them again.

## Risks

- The first suggestion is now the open note, so `Enter` right after `[[` links the note to itself. This is what the author asked for and what the editor does.
