## ADDED Requirements

### Requirement: The target stays centered until the user moves the view
After a jump, the target node MUST stay at the center of the screen for 1.5 seconds even if a thumbnail loads later and changes the size of nodes. This MUST end as soon as the user selects another node or moves the view (a drag, the wheel, a pinch, or an arrow key that scrolls the view), and the view MUST then stay where the user put it. The same MUST hold after switching in the modal of `media`.

#### Scenario: Sizes settle after a jump
- **WHEN** the search jumps to a node and a thumbnail near it finishes loading a moment later
- **THEN** the target node is still at the center of the screen

#### Scenario: An arrow key scrolls the view right after a jump
- **WHEN** the search jumps to a node with nothing to its right, the bar is closed, `→` is pressed at once and then a thumbnail finishes loading
- **THEN** the view stays where the key scrolled it and does not go back to the node

#### Scenario: The wheel right after a jump
- **WHEN** the search jumps to a node, the wheel is turned at once and then a thumbnail finishes loading
- **THEN** the view stays where the wheel scrolled it
