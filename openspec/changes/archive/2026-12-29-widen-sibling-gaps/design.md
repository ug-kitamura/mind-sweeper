## Decisions

- **Two values, one rule.** The gap between two siblings depends only on that pair: both headings, 6px; any other pair, 4px. A heading next to a non-heading gets 4px (the author's words: "6px between headings, 4px for the rest"). The rule is the function `siblingGap` in `src/domain/layout.ts`, used both when the height of a stack is measured and when the children are placed, so the two cannot disagree.
- **The layout reads `kind` itself.** `layoutTree` is generic over `NodeOf<N>`, which already has `kind`, so no callback is added.
- **No setting.** The author asked for a very small widening, not for a choice.
- **`groupPad` stays.** Between two unfolded headings the distance is the gap plus the padding of both groups, as before.

## Options the author saw (pictures, 2026-12-29)

Now (2px); headings only at 4px or 6px; all nodes at 4px or 6px; headings 6px with the rest 4px (chosen).
