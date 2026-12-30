## ADDED Requirements

### Requirement: View after undoing a fold of one node
"Undo" or "Redo" of a fold step other than "Expand all" and "Collapse all" MUST NOT change the zoom and MUST NOT fit the map. The selected node MUST be brought into view when it is outside the pane, as after "Undo" of a change of the note.

#### Scenario: The zoom stays
- **WHEN** on a map shown at 150% a node is folded and `Ctrl+Z` is pressed
- **THEN** the zoom is still 150% and the node is in the pane

#### Scenario: The view was moved away
- **WHEN** a node is folded, the view is scrolled until that node is outside the pane, and `Ctrl+Z` is pressed
- **THEN** the node is unfolded and inside the pane, at the same zoom

#### Scenario: After collapse all
- **WHEN** a map is zoomed to 150% on a deep node, "Collapse all" is pressed, a node is unfolded, and `Ctrl+Z` is pressed twice
- **THEN** after the first press the zoom is the one "Collapse all" left; after the second the zoom is 150% and the deep node is where it was

## MODIFIED Requirements

### Requirement: The outline folds its headings as the map does
While the active pane shows a note as a map, a heading of Obsidian's outline that has a heading under it SHOULD be folded exactly when its node is folded on the map: after a fold or unfold on the map (one node, "Expand all", "Collapse all", "Undo" or "Redo" of any fold, a jump that unfolds ancestors), after the note is opened or the pane comes to the front, and after the outline rebuilds its list. A heading without a heading under it has no fold in the outline and MUST be left alone.

#### Scenario: Folding on the map
- **WHEN** the heading "Plan", which has the heading "Steps" under it, is folded on the map
- **THEN** "Plan" is folded in the outline

#### Scenario: Undo of a fold on the map
- **WHEN** after that `Ctrl+Z` is pressed on the map
- **THEN** "Plan" is unfolded in the outline

#### Scenario: Collapse all and expand all
- **WHEN** "Collapse all" is chosen on the map, and then "Expand all"
- **THEN** every heading of the outline that has a heading under it is folded, and then none is

#### Scenario: Undo of collapse all
- **WHEN** only "Plan" is folded on the map, "Collapse all" is chosen, and then "Undo"
- **THEN** every heading of the outline that has a heading under it is folded, and then only "Plan" is

#### Scenario: Opening a note
- **WHEN** a note whose heading "Plan" was folded on the map last time is opened as a map
- **THEN** "Plan" is folded in the outline

#### Scenario: A heading with list items only
- **WHEN** a heading that has only list items under it is folded on the map
- **THEN** nothing changes in the outline
