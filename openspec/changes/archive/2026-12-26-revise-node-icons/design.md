## Context

The icons are one list, `NODE_ICONS` in `src/domain/icons.ts`. Its order is the order of the panel (`ui/palette.ts` walks it), and its emoji are what `splitIcon` reads at the start of a line. The panel is a CSS grid of three columns, so the number of rows follows from the number of icons.

## Decisions

- **Only the list changes.** Reordering `NODE_ICONS`, adding three entries and replacing two drawings is enough. `ui/palette.ts`, the grid in `styles.css` and the editor commands stay as they are.
- **The three additions** (the author, 2026-12-27): 👤 `user`, 🔍 `search`, ✏️ `pencil`. People (several) are merged into the single 👤; arrows are written as the characters → ← ↑ ↓ and get no icon.
- **Ids and names** (chosen by the AI): `person` ("Person" / "人"), `magnifier` ("Magnifier" / "虫めがね"), `pencil` ("Pencil" / "えんぴつ"). The id is `magnifier`, not `search`, so that it is not confused with the search feature (the header button and the string key `search`), and the tooltip names the object, as "Flag" and "Pin" do.
- **The emoji written to the note**: 👤 (U+1F464), 🔍 (U+1F50D) and ✏️ (U+270F with U+FE0F). As for the other icons, the selector is optional when reading, so `✏ ` is read too. The right-pointing 🔎 (U+1F50E) is not read: one emoji per icon, as for the rest of the list.
- **❗ and ❓ without the circle** (the author, 2026-12-27): the drawings are lucide `exclamation-mark` and `question-mark`. Only the drawing changes; the emoji and the ids (`important`, `question`) stay, so existing notes need nothing. The help button of the header keeps its "?" in a circle (it is Obsidian's own icon, a different thing).
- **Order** (the author, 2026-12-27): three columns, seven rows, one category per row — highlights (💡 ⭐ ❤️), attention (❓ ❗ ⚠️), done and writing (✔️ ❌ ✏️), places to return to (🚩 📌 🔍), reactions (👍 🙏 🔥), faces (🙂 😃 😐), and the last face with the robot and the person (😞 🤖 👤). The count stays a multiple of three, so no cell is empty. After seeing the first panel, the author moved ❤️ up to the first row and put 🙏 and 🔥 after 👍 (2026-12-27).
- **The drawing of 🔍** is the same shape as `TOOL_SVG.search` in `ui/icon-svg.ts`. It is written again in `domain/icons.ts`, because the domain layer does not import the screen layer.
- **Lucide version**: the shapes are copied from lucide 1.96.0. `THIRD-PARTY-NOTICES.md` already covers copied Lucide shapes, so it does not change.

## Risks

- A note that already has a line starting with 👤, 🔍 or ✏️ and a space will show a line drawing instead of the colored emoji. The file is not touched, and editing shows the emoji as before. This is the same behavior every other icon has had.
- The panel is one row (30px) taller. It is still far shorter than the map area at ordinary window sizes.
