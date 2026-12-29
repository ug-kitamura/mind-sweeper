## Context

- Folds are stored per file path in `data.json` (`folds`), as the names of the folded nodes. `MindMapView.setViewData` hands `folds[path]` to `MindMap.load`, which hands it to `EditorState.load`. `undefined` and `[]` were treated the same.
- `StoredData.setFolds` deleted the entry when the list was empty.
- The tree is built from the whole note (`parseMarkdown`) before anything is drawn. The cost of the first opening is in creating and measuring the elements of the visible nodes, not in parsing.

## Decisions

- **The rule lives in `src/domain/folds.ts`** (`foldForFirstOpening`): count the nodes below the root; when there are more than `LARGE_NOTE_NODES` (1,000), fold every node with children at depth 2 or deeper. The root and the first level stay unfolded, so the first and second levels are visible. Folding every deeper node (not only the second level) means that unfolding one branch shows one more level, not a whole subtree of thousands of nodes; it is what "Collapse all" does below the second level.
- **Who applies it**: `EditorState.load`, the only place folds are applied on loading. `folded: undefined` on a reset means nothing is remembered; `[]` means "remembered: nothing folded". `load` returns whether the rule folded anything, so the coordinator can fit the view and show the message. A reload of a file changed outside (`reset: false`) never applies it.
- **Counting**: one walk of the tree that is already built. Measured (see tasks) to be far below a millisecond per thousand nodes, so the fallback "always fold to the second level" is not needed.
- **Remembering an empty list**: `setFolds` keeps `[]`. `MindMapView.setViewData` remembers the folds right after the first load of a file with no entry, so "no entry" means "never opened as a map" from then on, even if the user never folds anything. The entry counts toward the 300 most recent files like any other.
- **The view**: when the rule folded the map, a remembered view state is not restored (its position was a point of the unfolded map); the map is fitted as a first opening. The remembered selection is still used, moved to its topmost folded ancestor as usual.
- **The message** is shown through the map's own messages, once per such opening.
- **No setting, no per-device value**: the rule protects the first opening only, and one "Expand all" undoes it for good.

## Not done

- Speeding up a fully unfolded large map and "Expand all" itself (#82).
- Writing folds from the converter.
