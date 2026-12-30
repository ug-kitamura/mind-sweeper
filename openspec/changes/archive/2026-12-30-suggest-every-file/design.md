# Design

## Context

`suggestLinks` (`src/obsidian/link-suggestions.ts`) takes its candidates from `getMarkdownFiles()`, ranks them itself and returns up to 20, of which the list (`src/ui/parts/link-suggest.ts`) shows 8. The text it inserts is `generateMarkdownLink`, which puts a `!` before anything that is not a note. The file import already deals with that (`linkTo` in `src/obsidian/file-import.ts`).

## Decisions

- **`getFiles()` as it is.** It returns what Obsidian knows, which follows Obsidian's own setting for unknown extensions. No list of extensions of our own.
- **The extension is shown for everything but notes**, as in Obsidian. It tells `photo.png` from `photo.md`, and needs no new mark or icon.
- **The rule for the order is in the domain** (`src/domain/link-targets.ts`), with unit tests. It takes the files, the recently opened paths and the match function (Obsidian's `prepareFuzzySearch`) from the outside. The number of places (8) is there too, in one place; the Obsidian layer no longer returns 20 for the list to cut to 8.
- **Five places for notes and three for other files when nothing is typed.** Obsidian remembers the 10 files opened last, mostly notes, so one common order would fill all eight places with notes and the images would still seem to be missing right after `[[`. A common order by date would do the opposite after many pictures were added. When one group has fewer files than its places, the other group takes the rest. Notes come first in the list, so the first suggestion is the same as before.
- **One ranking when something is typed.** Better match first; for the same score notes first, then the shorter name. Putting all notes before all other files was dropped: a loose match of eight notes would hide `photo.png` when `photo` is typed.
- **A note is matched by its name without the extension** (as before), another file by its name with it. With a `/` typed, the whole path is matched (as before).
- **An embed for images, gifs and videos, a link for the rest**, by the same function as the file import (`linkTo`), so that the two never differ. Obsidian's editor writes a link after `[[` and an embed after `![[`; on the map a picture is brought in to be seen, and `[[photo.png]]` would show only a name. To get a link, the `!` is deleted.
- **The `!` typed by hand.** When the text to insert starts with `!` and there is a `!` right before the `[[`, the replaced range starts at that `!`. For a note or another file a typed `!` is left alone: the person typed it, and it means something in Obsidian's Markdown view. How such an embed is shown on the map is issue 111.

- **Long names wrap** (found in the first review: a `.png` and a `.pdf` with one long name looked the same, and the folder was cut first). Wrapping by CSS alone keeps the whole name and the folder; cutting the middle of the name would need the row to be built differently and still hide a part.
- **The list never covers the line being typed** (first review; older than this change, but attachments make eight entries the normal case, also on a phone with the keyboard up). The room above and below the text from the `[[` to the caret is measured each time the list is drawn, and again when the view moves under the open list (the keyboard changing its height, the wheel over the map): below if it fits, else above if it fits, else the larger side with a `max-height` and scrolling. The wheel over the list must not reach the map, and the list needs its own `touch-action: pan-y` because the map has `none`.
- **A link is never without a text.** For a file that is not a note, Obsidian with Markdown links is believed to write `![](paper.pdf)` (from memory, not seen). Without the `!` that is an empty, invisible link. `linkTo` fills in the file name when the text is empty; this also covers a file dropped on the map.

## Risks

- `prepareFuzzySearch` runs over every file at each key. The cost grows with the number of attachments. Only the matches are sorted, and the check measures a vault of 20,000 files (`tasks.md`, 7).
- With Obsidian set to Markdown links, the text for a file that is not a note comes from `generateMarkdownLink` and is only seen in the real Obsidian (`docs/verification.md`).

## Not done

- More than eight suggestions. Typing narrows them.
- Names with characters that Obsidian cannot write in a link (`#`, `^`, `|`, `[`, `]`): they are inserted as Obsidian writes them, as when dropped on the map (`docs/backlog.md`).
- A small picture or an icon per kind of file in the list.
- Headings, blocks and aliases, and the inputs of code, quotes and tables (`docs/backlog.md`, unchanged).
