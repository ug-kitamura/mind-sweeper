# pointer-operations

## MODIFIED Requirements

### Requirement: Dropping files
Files MUST be droppable on the map. This MUST cover files outside the vault (of any type) and vault files brought from inside Obsidian (such as a drag from the file list). The result is as in `file-import`. While dragging, the target MUST change color the same way as when a node is dragged: its right half over the right half, its top half over the left half. Over the root both halves MUST show the color of the right half. Over the right half of a node that cannot have children the color MUST NOT change. The color MUST show on a selected node too, also while the map does not have the focus. The pointer MUST show that the files can be dropped from the moment they come onto the map, also at the moment they pass from one thing on the map to the next (not during a presentation, when nothing is taken). Drops of things that are not files (such as text) MUST NOT be accepted.

#### Scenario: While dragging
- **WHEN** an image file is dragged over the right half of the node `- Materials`
- **THEN** the right half of `Materials` changes color

#### Scenario: Over the left half
- **WHEN** an image file is dragged over the left half of the node `- Materials`
- **THEN** the top half of `Materials` changes color

#### Scenario: Over a selected node
- **WHEN** `- Materials` is selected and a note is dragged from Obsidian's file list over it
- **THEN** `Materials` changes color the same way as when it is not selected

#### Scenario: Coming onto the map and moving across nodes
- **WHEN** a note is dragged from Obsidian's file list onto the map and across several nodes
- **THEN** the "not allowed" pointer is not shown, not even for a moment

#### Scenario: Dragging text
- **WHEN** text selected in another pane is dragged over the map and dropped
- **THEN** the map does not accept it, and neither the tree nor the file changes

## ADDED Requirements

### Requirement: The label of a file drag chooses the place by touch
While a file of the vault is dragged over the map on Obsidian's mobile app, the label that Obsidian shows above the finger MUST choose the place, by the same rule as the label of a carried node ("The label of a touch drag chooses the place of the drop"). The color of the target MUST show through the label. When that label cannot be read, the point under the finger MUST choose, as on desktop.

#### Scenario: The label on the left half of a node
- **WHEN** on a phone a note is dragged from Obsidian's file list until the label covers the left half of `- Materials`, while the finger is below it
- **THEN** the top half of `Materials` changes color, and a drop adds the node just above `Materials`

#### Scenario: The label on the right half of a node
- **WHEN** on a tablet the left edge of the label is in the right half of `- Materials`
- **THEN** the right half of `Materials` changes color, and a drop adds the node at the end of its children
