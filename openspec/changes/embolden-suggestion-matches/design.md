# Design

## Decisions

- **The bold characters are those Obsidian's search reports.** `prepareFuzzySearch`, which already decides what is listed, returns the matched ranges with the score. So the bold always explains the listing, also when the typed characters match in several separate places. A search of our own for the typed text would show nothing in that case.
- **The ranges are turned into ranges of the shown name in `src/domain/link-targets.ts`** (`nameMatches`), because that file decides which text is compared: the name, the name with the extension, or with a `/` the whole path. What lies in the folder or in the extension is cut off. With a `/` typed, the part that matches in the name is bold and the folder is not, as the author asked ("only the file name, not the path").
- **The label of the extension does not change.** It is semibold already, and it is a label rather than the name. When only the extension is typed (`[[png`), no character of the name needs to be bold.
- **Ranges that touch or overlap are joined**, so that a word matched character by character is one element (ligatures, characters of two code units).
- **Our own elements, not Obsidian's `renderResults`.** The list is drawn in `src/ui/`, which must not import `obsidian`. The class is ours and the weight is the theme's `--font-bold`.
- **The ranges are computed only for the files listed** (at most 200), not for every file that matches.

## Risks

- Bold letters are a little wider, so a long name can wrap one character earlier while typing. The list already allows rows of several lines.
