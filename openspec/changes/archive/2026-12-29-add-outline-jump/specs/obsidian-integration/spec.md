## ADDED Requirements

### Requirement: Showing the place Obsidian asks for
When Obsidian asks the map to show a place of the open note (a heading chosen in the outline, or a link to a heading or a block that opens in a pane showing the map), the map MUST jump to the node on that line as a jump in search does: folded ancestors unfolded, the node selected and centered, the zoom unchanged, a tall block shown in full. The fold state of the node itself MUST NOT change. The node MUST be found by its line in the file, not by its text.

#### Scenario: A heading under folded ancestors
- **WHEN** a heading whose parent heading is folded is chosen in the outline
- **THEN** the parent is unfolded, the heading's node is selected and at the center of the screen, and the zoom is as before

#### Scenario: The node's own fold stays
- **WHEN** a folded heading is chosen in the outline
- **THEN** its node is selected and stays folded

#### Scenario: Two headings with the same text
- **WHEN** a note has two headings "Notes" and the second one is chosen in the outline
- **THEN** the second node is selected

#### Scenario: A link to a heading
- **WHEN** a link `[[note#Plan]]` opens in a pane that shows `note` as a map
- **THEN** the node of the heading "Plan" is selected and at the center of the screen

### Requirement: Conditions of showing a place
Before the map jumps on Obsidian's request, an input in progress MUST be committed. The file MUST NOT change. A request without a place (restoring a pane, going back in history) MUST NOT move the map, and neither MUST a place in the front matter. During a presentation, a node that is not shown MUST NOT be jumped to. When the request comes from the outline, the map MUST take the keyboard focus.

#### Scenario: No place
- **WHEN** Obsidian restores the pane without a line or a heading
- **THEN** the selection and the view stay as they are

#### Scenario: Keys after choosing in the outline
- **WHEN** a heading is chosen in the outline and `↓` is pressed
- **THEN** the selection moves on the map

### Requirement: Color of the node jumped to
The text of the node jumped to on Obsidian's request MUST be painted in the same orange as the search keyword, over its whole text. The color MUST be removed when another node is selected or when the content of the note changes. It MUST be painted without rewriting the DOM of the rendered text, and MUST stay through a search (the keyword is painted as before).

#### Scenario: Painted after the jump
- **WHEN** a heading is chosen in the outline
- **THEN** the text of its node is orange and the node has the selection color

#### Scenario: Removed when the selection moves
- **WHEN** another node is selected after the jump
- **THEN** no text is orange

### Requirement: The outline marks the heading of the selection
While the active pane shows a note as a map, Obsidian's outline SHOULD mark the heading the selected node is under: the selected node itself when it is a heading, else its nearest heading ancestor, and no heading when there is none. The mark SHOULD follow the selection on the map, and SHOULD be there again after the outline rebuilds its list. The outline offers no public way to set its mark; when the way used is not there, nothing MUST happen and no error MUST be shown.

#### Scenario: After choosing in the outline
- **WHEN** a heading is chosen in the outline
- **THEN** that heading is marked in the outline

#### Scenario: Following the selection
- **WHEN** a list item under the heading "Plan" is selected on the map
- **THEN** "Plan" is marked in the outline

#### Scenario: An outline of another shape
- **WHEN** the outline view does not have the method the mark is set with
- **THEN** nothing is marked and nothing fails
