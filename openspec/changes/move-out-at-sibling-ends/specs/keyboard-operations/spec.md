## ADDED Requirements

### Requirement: Moving out at the ends of the siblings
When the selected node is the bottom one among its siblings, `Ctrl+↓` MUST act exactly as `Ctrl+←` (the node becomes the sibling just below its parent). When it is the top one, `Ctrl+↑` MUST move it to be the sibling just above its parent. When the parent is the root, both MUST do nothing, like `Ctrl+←`. Keeping or changing the kind, and the notice when the node cannot be placed, MUST follow the same rules as `Ctrl+←`. The same node MUST stay selected after the move.

#### Scenario: Down at the bottom
- **WHEN** "C", the last child of "A", is selected and `Ctrl+↓` is pressed
- **THEN** "C" becomes the sibling just below "A" and stays selected, as with `Ctrl+←`

#### Scenario: Up at the top
- **WHEN** "B", the first child of "A", is selected and `Ctrl+↑` is pressed
- **THEN** "B" becomes the sibling just above "A" and stays selected

#### Scenario: At the ends under the root
- **WHEN** the last first-level node is selected and `Ctrl+↓` is pressed, or the first first-level node is selected and `Ctrl+↑` is pressed
- **THEN** nothing changes

#### Scenario: Cannot be placed
- **WHEN** a quote that is the last child of a heading followed by another heading is selected and `Ctrl+↓` is pressed
- **THEN** the quote does not move and the notice that it cannot be placed shows at the bottom right, as with `Ctrl+←`
