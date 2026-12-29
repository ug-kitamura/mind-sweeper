## Why

The vertical gap between sibling nodes is 2px for every kind of node. The author found it a little too tight (issue #83), most of all where headings are stacked: their frames almost touch. After comparing pictures of several values, the author chose 6px between two headings and 4px everywhere else (2026-12-29).

## What Changes

- The vertical gap between two siblings is 4px (was 2px).
- The vertical gap between two siblings that are both headings is 6px (was 2px).
- The padding above and below the group of a node that has children (3px) does not change.

## Impact

- Spec `map-appearance`: requirement "Vertical gap between siblings" is added. (The sentence in "Look of nodes" that the gap is tight stays: 4px is still tight, and that requirement is too long to modify under `validate --strict`.)
- Code: `src/domain/layout.ts` (`DEFAULT_LAYOUT`, `siblingGap`).
- Tests: `test/layout.test.ts` (new); `test/e2e/touch-carry.cjs` (one step zoomed around a fixed point of the screen and lost its node above the view once the map grew taller; it now zooms around the node).
- Documents: `docs/design-notes.md` (the Look section).
- No setting is added. Every map gets a little taller.
