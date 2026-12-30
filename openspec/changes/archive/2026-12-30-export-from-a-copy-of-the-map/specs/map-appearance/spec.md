## MODIFIED Requirements

### Requirement: What is always drawn
The node being edited, the selected node (the primary one), a node with the keyboard focus inside it (a link), nodes being dragged, nodes that show an image or a video, and nodes that have not been measured and placed yet (just created, content just changed, or Markdown still being rendered) MUST be drawn wherever they are. When an export copies the map for its picture, everything MUST be drawn until it is copied.

#### Scenario: The node being edited stays
- **WHEN** a node of a large unfolded map is being edited and the view is panned until that node is far outside the pane
- **THEN** the input field is still there with what was typed and still has the focus, and panning back shows it as it was

#### Scenario: A node can be edited before the next layout
- **WHEN** a node that is not drawn is selected and its editing is started at once, before the map is laid out again (`End`, then `F2`)
- **THEN** the input field opens on it and has the focus

#### Scenario: Leaving a focused link does not take the keys away
- **WHEN** a link in a node of a large unfolded map has the keyboard focus, another node is selected, and the view is moved until the node with the link is far outside the pane
- **THEN** the arrow keys still move the selection

#### Scenario: The export is complete
- **WHEN** a branch of a large unfolded map with most of its nodes outside the pane is exported as a picture
- **THEN** the picture shows every node and branch of it, and afterwards only what is near the pane is drawn again

#### Scenario: Dragged nodes stay drawn
- **WHEN** two selected nodes far apart are dragged together on a large unfolded map
- **THEN** both are drawn until they are dropped

#### Scenario: The map is laid out during a drag
- **WHEN** nodes are being dragged, one of them far outside the pane, and a heading above it is folded in Obsidian's outline
- **THEN** that node is drawn at its new place

#### Scenario: A node drawn because it was selected has its color
- **WHEN** on a phone or a tablet, with the search bar open on a large unfolded map, a node that holds the keyword and is not drawn is selected, and the view is moved to it
- **THEN** the keyword in it has its color

#### Scenario: Nodes with pictures stay drawn
- **WHEN** a large unfolded map has a node with an image far outside the pane
- **THEN** that node is drawn
