## Why

While a pane shows a note as a mind map, the folds of the heading nodes on the map and the folds of the headings in Obsidian's outline are independent: folding a heading on the map leaves the outline as it was, and the other way round. The author wants the two to show the same thing (issue 90, 2026-12-29). For notes shown as Markdown the community plugin "Synchronise Outline Folds" does this; it does not act on the map, so the map side is done here, for the folds of headings only.

## What Changes

- **Map to outline**: while the pane that shows the map is the one the outline follows, a heading of the outline is folded exactly when its node is folded on the map. This holds after a fold on the map (one node, "Expand all", "Collapse all", a jump that unfolds ancestors), after the note is opened, after the pane comes to the front, and after the outline rebuilds its list.
- **Outline to map**: folding or unfolding a heading in the outline (its arrow, the outline's "Collapse all", its keys) folds or unfolds that heading's node on the map. The map shows the heading that changed, as after a fold on the map, and the fold is remembered as any fold of the map.
- Only the headings that have a heading under them are concerned: the outline offers no fold for the others.

Not in this change:

- Folds of a note shown as Markdown (the community plugin does that).
- A setting to turn this off.
- Showing an already open note in its existing tab (the author solved it with the community plugin "Focus Existing Tab"; it stays out of this plugin).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `obsidian-integration`: the folds of headings are the same on the map and in the outline.

## Impact

- `src/editor/editor.ts`, `src/editor/state.ts`, `src/editor/access.ts` (the headings with their lines and folds; folding headings by line)
- `src/ui/mind-map.ts`, `src/ui/parts/commands.ts`, `src/ui/ports/parts.ts`
- `src/obsidian/outline-folds.ts` (new), `src/obsidian/view.ts`, `src/obsidian/host.ts`
- Tests: `test/lines.test.ts`, `test/e2e/outline.cjs`, `test/harness.ts`
- `docs/design-notes.md`, `docs/verification.md`, `README.md`, `README.ja.md`
- The folds of the outline are read and set through parts of the outline view that are not public API (`collapsed`, `collapsible`, `setCollapsed` of its items). Each is looked for before it is used, and nothing happens when it is not there.
