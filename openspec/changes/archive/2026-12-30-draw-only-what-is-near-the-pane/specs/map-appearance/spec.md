## ADDED Requirements

### Requirement: Only what is near the pane is drawn on a large map
When more than 400 nodes are shown (the number above which positions are not animated), a node or a branch that lies wholly outside the pane enlarged by a margin MUST NOT be drawn: the browser neither lays it out, paints it nor finds it under the pointer. It MUST be drawn again in the same step that brings it inside that area, so that no node or branch is ever seen missing. When 400 nodes or fewer are shown, everything MUST be drawn.

#### Scenario: Most of a large unfolded map is not drawn
- **WHEN** a note of several thousand nodes is unfolded with "Expand all" and the view is zoomed to 100%
- **THEN** every node whose box touches the pane is drawn, the number of nodes that are drawn is a small part of the nodes shown, and the nodes far from the pane have their elements but are not drawn

#### Scenario: Panning shows no hole
- **WHEN** the view of that map is panned with the wheel, by dragging the background, or with two fingers, step after step
- **THEN** on every frame, every node and every branch that touches the pane is drawn

#### Scenario: A pane that grows shows no hole
- **WHEN** the pane of that map becomes larger (a sidebar is closed, the window is enlarged, a presentation begins)
- **THEN** every node and every branch that touches the larger pane is drawn in the first frame that shows it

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
Whether a node is drawn MUST NOT change the places and sizes of nodes, the bounds of the map, the selection, the search, the jumps, the keys, dragging, or the note. A node that is not drawn keeps its last measured size. When its content, a setting, a presentation or a style change that Obsidian reports can change its size, it MUST be measured again before the layout uses it. If it has another size when it is drawn again (a style change that was not reported), the layout MUST be run again.

#### Scenario: A change outside the pane uses the new size
- **WHEN** the text of a node that is not drawn changes (an undo, an edit from another pane, a paste elsewhere that moves it)
- **THEN** the layout places the nodes with the size of the new text, as when everything is drawn

#### Scenario: A setting changes the size of every node
- **WHEN** the setting "Characters per line" is changed while a large unfolded map is open
- **THEN** every node is placed as when everything is drawn, also the nodes far outside the pane

#### Scenario: A presentation changes the size of some nodes
- **WHEN** a presentation is started on a large unfolded map in which a node far outside the pane has a comment inside its line
- **THEN** every node is placed as when everything is drawn, that node with its size without the comment

#### Scenario: Another theme changes the size of every node
- **WHEN** Obsidian reports a style change (another theme, a CSS snippet turned on) that makes every node larger while a large unfolded map is open
- **THEN** every node is placed as when everything is drawn, also the nodes far outside the pane, "Fit to view" fits the new bounds, and panning afterwards moves the nodes by exactly the distance panned

#### Scenario: A reported style change that changes no size costs little
- **WHEN** Obsidian reports a style change while a large unfolded map is open, and no node that is drawn has another size than before, at any zoom
- **THEN** the nodes that are not drawn are neither drawn nor measured, and nothing is laid out again

#### Scenario: The report comes after the change was seen
- **WHEN** a style makes every node larger, the nodes near the pane have already been laid out with their new sizes, and only then does Obsidian report the style change
- **THEN** every node is placed as when everything is drawn, also the nodes far outside the pane

#### Scenario: A style changes sizes behind the map's back
- **WHEN** the size of nodes that are not drawn changes by a style without Obsidian reporting it, and the view is moved to them
- **THEN** the layout is run again with their new sizes

### Requirement: An action on the map restyles only what it is about
Pressing, dragging and letting go the background or a node, moving the pointer over nodes, selecting, editing, the focus entering or leaving the map, and opening a menu or the search MUST NOT make the browser work out the style of every node again. On a map of about 8,000 shown nodes, at 100% in a pane of 1400x820, each MUST restyle fewer than 1,000 elements in any one pass; dragging grows with the nodes drawn, not with the nodes shown. What is seen MUST stay as described elsewhere.

#### Scenario: The background is grabbed at once
- **WHEN** the background of a note of several thousand nodes, unfolded with "Expand all" and shown at 100%, is pressed with the mouse, moved and let go, with the focus in the map before or not
- **THEN** the grabbing hand shows from the press to the release and the map follows from the first move, and in none of these does the browser restyle 1,000 elements or more in one pass

#### Scenario: A node is dragged on a large map
- **WHEN** a node of that map is pressed, dragged over another one and dropped, and the move is undone
- **THEN** the grabbing hand shows and no fold mark shows while it is dragged, both are as before after the drop, and in none of these does the browser restyle 1,000 elements or more in one pass

#### Scenario: Selecting, editing and the focus on a large map
- **WHEN** nodes of that map are selected by click and by key, one is edited, the focus leaves the map and comes back, a menu is opened, and the search is opened and closed
- **THEN** the selected node is paler while the focus is outside, and in none of these does the browser restyle 1,000 elements or more in one pass

#### Scenario: Obsidian's navigation bar goes and comes on a phone
- **WHEN** a large unfolded map is open on a phone, and Obsidian's navigation bar goes (as while the keyboard is open) and comes back
- **THEN** the buttons at the bottom left come down and go up with it, and in neither does the browser restyle 1,000 elements or more in one pass

### Requirement: What is always drawn
The node being edited, the selected node (the primary one), a node with the keyboard focus inside it (a link), nodes being dragged, nodes that show an image or a video, and nodes that have not been measured and placed yet (just created, content just changed, or Markdown still being rendered) MUST be drawn wherever they are. While a picture is exported, everything MUST be drawn.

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
