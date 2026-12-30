## Context

The review reads `styles.css` with a list of browser features and reports `multicolumn` and `css-clip-path` as "only partially supported by Obsidian 1.7.4", and `:has` as slow. None of the three is a defect here (the features work in every Obsidian from `minAppVersion` on), so the aim is only that the warnings go and nothing else changes. The `:has` and `clip-path` places show on phones and tablets only; the author checks those by hand before the release.

## Decisions

### The help: two column boxes filled by a rule

- Multi-column layout balanced the sections by height on its own. Without it, somebody has to say which sections go left. `helpColumns(sections)` in `src/ui/rules/help.ts` does: a section weighs its rows plus one (the heading), and the split is the one where the taller side is shortest; on a tie the left side gets more, as the browser did.
- With today's tables this gives the same split as the browser: three and three sections on desktop, five and four on a tablet (three of fingers and two of keys on the left).
- The body is a wrapping flex row: each column box is `flex: 1 1 280px`, the gap between them 28px. Below 588px of room the second box goes under the first, in the same order as before. This is the same threshold as `columns: 2 280px` with `column-gap: 28px`.
- Seen in the pictures: with multi-column layout the top margin of the heading at the top of the right column was dropped, so the right column started 6px higher than the left. Now both start level. To keep every other distance, the 6px above the first heading are padding of the body and the headings have no top margin (margins do not join across the column boxes). In one column the help is the same to the pixel.
- Dropped: a CSS grid of sections (rows of two sections; the order would read left to right and the heights of a row would be tied together, which looks different), and `flex-direction: column` with wrapping (needs a fixed height).

### The search bar on a phone: a class on the root

- `SearchController` toggles `is-searching` on `stage.root` where it opens and closes the bar. The rule becomes `.mind-sweeper-phone .mind-sweeper-root.is-searching .mind-sweeper-palette`.
- The class is set by the part that owns the bar, not by the widget: `SearchBar` does not know what its parent is for.

### The "Edit" box: the box cuts, the button is drawn

- A box shadow cannot be cut on one side by the element that casts it without `clip-path` or a mask (which the review reports too). So the element that casts the shadow goes one level in: `.mind-sweeper-edit-buttons` loses its border, background and shadow, keeps `overflow: hidden` and gets 12px of padding above, to the right and below (none on the left); the button inside gets the border, the background, the rounded right corners and the shadow. The result is the same picture as `clip-path: inset(-12px -12px -12px 0)`: the shadow is cut on the left edge and 12px away on the other sides.
- The box does not take touches in its padding (`pointer-events: none`; the button takes them), so the map under the 12px stays reachable as before.
- The box holds one button ("Edit"), which this relies on. With a second button the box would need an inner element; the comment in `styles.css` says so.
- The colors of a pressed and a switched-on button were a translucent color over the box's background. The button now paints both layers itself.
- Dropped: raising "Undo" and "Redo" above the box so that they cover its shadow (their own shadow would then fall on "Edit" and thicken the line between the boxes).

### The check

- `test/check-structure.mjs` already reads `styles.css` for the class prefix. It gets one more rule: the declarations `columns`, `column-*` (not `grid-template-columns`), `break-inside` and `clip-path`, and the selector `:has(`, are reported. `column-gap` is refused as well; flex and grid use `gap`.

## Risks

- A theme or snippet that styled `.mind-sweeper-edit-buttons` as a box would now style a transparent frame. No such theme is known; the class is not documented.
- The split of the help follows the number of rows, not the measured height. A future table with many long descriptions could be less even than the browser's balance. The unit test holds today's split, so a change of the tables shows it.
