## ADDED Requirements

### Requirement: Only what is near the pane is drawn on a large map
When more than 400 nodes are shown (the number above which positions are not animated), a node or a branch that lies wholly outside the pane enlarged by a margin MUST NOT be drawn: the browser neither lays it out, paints it nor finds it under the pointer. It MUST be drawn again in the same step that brings it inside that area, so that no node or branch is ever seen missing. When 400 nodes or fewer are shown, everything MUST be drawn.

#### Scenario: Most of a large unfolded map is not drawn
- **WHEN** a note of several thousand nodes is unfolded with "Expand all" and the view is zoomed to 100%
- **THEN** every node whose box touches the pane is drawn, the number of nodes that are drawn is a small part of the nodes shown, and the nodes far from the pane have their elements but are not drawn

#### Scenario: Panning shows no hole
- **WHEN** the view of that map is panned with the wheel, by dragging the background, or with two fingers, step after step
- **THEN** on every frame, every node and every branch that touches the pane is drawn

#### Scenario: Zooming out draws what comes into the pane
- **WHEN** the view of that map is zoomed out to the lowest zoom
- **THEN** every node and every branch that touches the pane is drawn

#### Scenario: A small map is drawn in full
- **WHEN** a map shows 400 nodes or fewer, and the view is panned until all nodes are outside the pane
- **THEN** every node and every branch is still drawn

#### Scenario: Folding below the number draws everything again
- **WHEN** a large unfolded map is folded with "Collapse all" so that 400 nodes or fewer are shown
- **THEN** every node and every branch is drawn

#### Scenario: Places and bounds are the same
- **WHEN** a large note is unfolded with "Expand all"
- **THEN** the zoom and position after it, and after "Fit to view", are the same as when every node is drawn, and the place of every node is the same

#### Scenario: A jump goes to a node that was not drawn
- **WHEN** on a large unfolded map the search, the outline or a link jumps to a node far outside the pane
- **THEN** the node is selected, centered and drawn, with its color of the jump or of the keyword, and the nodes and branches around it are drawn

#### Scenario: Keyboard navigation reaches nodes that were not drawn
- **WHEN** on a large unfolded map the selection is moved with the arrow keys past the edge of the pane
- **THEN** the view follows as before and the newly selected node and its neighbors are drawn

#### Scenario: A branch that crosses the pane is drawn
- **WHEN** a parent is above the pane and its child is below the pane, so that only the curve between them crosses the pane
- **THEN** that curve is drawn

### Requirement: Not drawing a node changes nothing else
Whether a node is drawn MUST NOT change the places and sizes of nodes, the bounds of the map, the selection, the search, the jumps, keyboard navigation, dragging, or what is written to the note. A node that is not drawn keeps its last measured size. When its content changes, or a setting that changes the size of nodes changes, it MUST be measured again before the layout uses its size. If it has another size when it is drawn again, the layout MUST be run again.

#### Scenario: A change outside the pane uses the new size
- **WHEN** the text of a node that is not drawn changes (an undo, an edit from another pane, a paste elsewhere that moves it)
- **THEN** the layout places the nodes with the size of the new text, as when everything is drawn

#### Scenario: A setting changes the size of every node
- **WHEN** the setting "Characters per line" is changed while a large unfolded map is open
- **THEN** every node is placed as when everything is drawn, also the nodes far outside the pane

### Requirement: What is always drawn
The node being edited, the selected node (the primary one), nodes being dragged, nodes that show an image or a video, and nodes that have not been measured and placed yet (just created, content just changed, or Markdown still being rendered) MUST be drawn wherever they are. While a picture is exported, everything MUST be drawn.

#### Scenario: The node being edited stays
- **WHEN** a node of a large unfolded map is being edited and the view is panned until that node is far outside the pane
- **THEN** the input field is still there with what was typed and still has the focus, and panning back shows it as it was

#### Scenario: The export is complete
- **WHEN** a branch of a large unfolded map with most of its nodes outside the pane is exported as a picture
- **THEN** the picture shows every node and branch of it, and afterwards only what is near the pane is drawn again

#### Scenario: Nodes with pictures stay drawn
- **WHEN** a large unfolded map has a node with an image far outside the pane
- **THEN** that node is drawn
