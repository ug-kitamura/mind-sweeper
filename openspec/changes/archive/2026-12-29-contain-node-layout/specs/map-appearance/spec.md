## ADDED Requirements

### Requirement: Containment of nodes
Every node element MUST tell the browser, with CSS containment of layout and of style, that what is inside it does not affect the layout of anything outside it, so that many nodes can be created or changed at once without the browser working through the whole map for each. The containment MUST NOT include paint or size: what is drawn outside the node's box (the fold mark, the mark of the selection, the marks of a drop) stays visible, and a node keeps the size of its content.

#### Scenario: A node is contained
- **WHEN** a note is shown as a map
- **THEN** the computed `contain` of every node element includes `layout` and `style`, and includes neither `paint` nor `size`

#### Scenario: The look does not change
- **WHEN** a node with children is shown
- **THEN** its fold mark is drawn to the right of the node, outside its box, as before, and the node is as wide and as high as its content
