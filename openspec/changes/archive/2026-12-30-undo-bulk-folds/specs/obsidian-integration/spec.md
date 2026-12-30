## ADDED Requirements

### Requirement: View after undoing expand all or collapse all
"Undo" of an "Expand all" or "Collapse all" step MUST also put the view back: the zoom, and the point of the map at the center of the pane, as they were just before the step. "Redo" of such a step MUST put the view back as it was when "Undo" was asked. Nodes that come back MUST NOT be shown at another place or zoom first. When that view is not known, the map MUST be fitted like a note opened for the first time, with the selected node in view. Other steps keep their view rule.

#### Scenario: Undo expand all
- **WHEN** a map with folded branches is shown at 100% with a node away from the root at the center, "Expand all" is pressed (the whole map is fitted at a smaller zoom) and then `Ctrl+Z`
- **THEN** the zoom is 100% and the same node is at the center, as before "Expand all"

#### Scenario: Redo after that
- **WHEN** after that `Ctrl+Shift+Z` is pressed
- **THEN** everything is unfolded and the whole map is fitted again, as it was when `Ctrl+Z` was pressed

#### Scenario: Undo collapse all
- **WHEN** a map is zoomed to 150% on a deep node, "Collapse all" is pressed and then `Ctrl+Z`
- **THEN** the zoom is 150% and the deep node is where it was

#### Scenario: The view was moved after the step
- **WHEN** "Expand all" is pressed, the view is scrolled and zoomed by hand, `Ctrl+Z` is pressed and then `Ctrl+Shift+Z`
- **THEN** after the redo the view is where it was scrolled and zoomed to

#### Scenario: Undo and redo before the nodes are placed
- **WHEN** "Expand all" is pressed on a map shown at 120%, and `Ctrl+Z` and then `Ctrl+Shift+Z` are pressed before the unfolded nodes are placed
- **THEN** everything is unfolded, the map is fitted like a note opened for the first time with the selected node in view, and it is not left at the zoom and position it had before "Expand all"

#### Scenario: The view is not known
- **WHEN** on a long note with tables and code a node far down is selected, "Collapse all" is pressed while the view is not known, and then `Ctrl+Z`
- **THEN** the folds and the selection return, the map is fitted like a note opened for the first time (between 50% and 100% on desktop), and the selected node is inside the pane, as long as the tables and code are drawn within the wait that "Expand all" allows for drawing (0.3 seconds)

#### Scenario: Undo of an edit
- **WHEN** a node is deleted and `Ctrl+Z` is pressed
- **THEN** the zoom does not change and the node that returns is brought into view, as before

## MODIFIED Requirements

### Requirement: The outline folds its headings as the map does
While the active pane shows a note as a map, a heading of Obsidian's outline that has a heading under it SHOULD be folded exactly when its node is folded on the map: after a fold or unfold on the map (one node, "Expand all", "Collapse all", "Undo" or "Redo" of one of those two, a jump that unfolds ancestors), after the note is opened or the pane comes to the front, and after the outline rebuilds its list. A heading without a heading under it has no fold in the outline and MUST be left alone.

#### Scenario: Folding on the map
- **WHEN** the heading "Plan", which has the heading "Steps" under it, is folded on the map
- **THEN** "Plan" is folded in the outline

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
