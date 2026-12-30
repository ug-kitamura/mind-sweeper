## Why

The community review of 0.2.2 lists 73 warnings. The author decided (2026-12-30, issue #97) to remove the 64 that can go without changing how the plugin looks or behaves, so that a new warning stands out in later reviews. This change is the first part: the five warnings about `styles.css` that come from three CSS features. The 59 `createElement` places are a change of their own, after issues #82 and #94.

## What Changes

- The two columns of the help are no longer made with multi-column layout (`columns`, `column-gap`, `break-inside`; 3 warnings). The help puts its sections into two column boxes that sit side by side when there is room and one above the other when there is not. Which sections go left is decided by a rule from the number of rows.
- The panel no longer finds out with `:has()` that the search bar is shown on a phone (1 warning). The map's root carries the class `is-searching` while the bar is shown.
- The shadow of the "Edit" box at the bottom left is no longer cut with `clip-path` (1 warning). The box becomes a transparent frame that cuts off what leaves it, and the button inside carries the border, the background and the shadow.
- `npm run check:structure` fails when `styles.css` uses one of the three features again.
- Nothing changes for users, with one small exception: in the two-column help the right column now starts level with the left one (it started 6px higher). The help in one column, the panel on a phone and the three buttons look the same.

## Impact

- Spec `distribution`: requirement "CSS features the community review warns about" is added.
- Code: `styles.css`, `src/ui/rules/help.ts` (`helpColumns`), `src/ui/widgets/help-dialog.ts`, `src/ui/parts/search-controller.ts`, `test/check-structure.mjs`.
- Tests: `test/device.test.ts` (the split), `test/e2e/touch-header.cjs` (the columns of the help, the class), `test/e2e/tools.cjs` and `test/e2e/touch-edit.cjs` (the edit box is measured by its button).
- Documents: `docs/backlog.md` (the table of the review), `docs/design-notes.md`, `docs/verification.md` (what to look at on a phone and a tablet).
- Kept as decided on 2026-12-27: `all: unset` (5 warnings) and `!important` (4 warnings).
