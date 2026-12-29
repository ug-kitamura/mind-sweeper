## ADDED Requirements

### Requirement: The outline folds its headings as the map does
While the active pane shows a note as a map, a heading of Obsidian's outline that has a heading under it SHOULD be folded exactly when its node is folded on the map: after a fold or unfold on the map (one node, "Expand all", "Collapse all", a jump that unfolds ancestors), after the note is opened or the pane comes to the front, and after the outline rebuilds its list. A heading without a heading under it has no fold in the outline and MUST be left alone.

#### Scenario: Folding on the map
- **WHEN** the heading "Plan", which has the heading "Steps" under it, is folded on the map
- **THEN** "Plan" is folded in the outline

#### Scenario: Collapse all and expand all
- **WHEN** "Collapse all" is chosen on the map, and then "Expand all"
- **THEN** every heading of the outline that has a heading under it is folded, and then none is

#### Scenario: Opening a note
- **WHEN** a note whose heading "Plan" was folded on the map last time is opened as a map
- **THEN** "Plan" is folded in the outline

#### Scenario: A heading with list items only
- **WHEN** a heading that has only list items under it is folded on the map
- **THEN** nothing changes in the outline

### Requirement: Headings are paired by line, and only when the outline is up to date
The headings of the outline and of the map MUST be paired by their line in the file. Nothing MUST be folded on either side while the outline does not list exactly the headings of the map (the note has changes that are not saved yet). An outline that shows another file MUST be left alone, and so MUST every outline while another pane is in front.

#### Scenario: Changes that are not saved yet
- **WHEN** a heading was added on the map and the file is not saved yet, and another heading is folded on the map
- **THEN** the outline does not change until it lists the new heading, and then matches the map

#### Scenario: A fold in the outline meanwhile
- **WHEN** a heading is folded in the outline while it does not list the headings of the map
- **THEN** its node is folded on the map once the outline lists them again

#### Scenario: An outline of another file
- **WHEN** the outline shows another file and a heading is folded on the map
- **THEN** the outline does not change

### Requirement: A fold in the outline folds the node on the map
While the active pane shows a note as a map, folding or unfolding a heading in Obsidian's outline (its arrow, the outline's "Collapse all", its keys) MUST fold or unfold the node of that heading on the map, and only that node. The map MUST show the first heading that changed, as after a fold on the map, and the fold MUST be remembered like a fold made on the map.

#### Scenario: Folding in the outline
- **WHEN** the arrow of "Plan" is pressed in the outline
- **THEN** the node "Plan" is folded on the map, and its sibling headings are as they were

#### Scenario: Unfolding in the outline
- **WHEN** the arrow of the folded "Plan" is pressed again in the outline
- **THEN** the node "Plan" is unfolded on the map, and the headings under it keep their own folds

### Requirement: What a fold from the outline leaves alone
Before a fold from the outline changes the map, an input in progress MUST be committed. The file MUST NOT change. When the selected node is inside a heading that gets folded, the selection MUST move to that heading. During a presentation a fold in the outline MUST NOT change the map.

#### Scenario: The selection was inside
- **WHEN** a list item under "Steps" is selected and "Plan" is folded in the outline
- **THEN** "Plan" is selected

#### Scenario: During a presentation
- **WHEN** a heading is folded in the outline while the map is presenting
- **THEN** the map does not change

### Requirement: Folds are matched without Obsidian's public API
The outline offers no public way to read or set its folds. Every part of the outline that is used MUST be looked for before it is used; when one is not there, nothing MUST be folded on either side and no error MUST be shown.

#### Scenario: An outline of another shape
- **WHEN** the items of the outline do not have the method a fold is set with
- **THEN** a fold on the map changes nothing in the outline and nothing fails
