## ADDED Requirements

### Requirement: Pinch and two-finger pan
With two fingers on the map, moving them apart or together (a pinch) MUST zoom around the point midway between them, and moving them together MUST pan the view by the movement of that point, however fast: two fingers MUST NOT switch the view or open a sidebar. The zoom MUST stay within the limits (20% to 250%). Both MUST work during a presentation too. Fingers on the panel, the search bar or an input field MUST NOT pinch the map.

#### Scenario: Pinch out
- **WHEN** two fingers are put on the background at 100% and moved apart until they are twice as far from each other
- **THEN** the zoom is 200%, and the point of the map that was midway between the fingers is still midway between them

#### Scenario: Pinch at the limit
- **WHEN** two fingers are moved apart at 250%
- **THEN** the zoom stays at 250%

#### Scenario: Move two fingers together
- **WHEN** two fingers are put on the map and both are moved 100px to the right without changing the distance between them
- **THEN** the view moves 100px to the right and the zoom does not change

#### Scenario: Flick two fingers sideways on a phone
- **WHEN** on a phone two fingers are put on the map, moved 120px to the right within 0.2 seconds and lifted
- **THEN** the view has moved 120px to the right, the map is still shown and no sidebar is opened

#### Scenario: Pinch during a presentation
- **WHEN** two fingers are moved apart on the map during a presentation
- **THEN** the map is zoomed

### Requirement: A second finger undoes the first
When the second finger lands, whatever the first finger had started MUST be undone: a long press MUST NOT start editing, a node being dragged MUST NOT move, and the selection MUST return to what it was before the first finger landed. After a pinch, the finger that stays on the screen MUST NOT select, fold, drag or pan until every finger has been lifted.

#### Scenario: The first finger is on a node
- **WHEN** the root is selected, one finger is put on the node "Purpose", a second finger is put on the background and the two are moved apart
- **THEN** the map is zoomed, the root is still selected, and "Purpose" is neither folded, edited nor moved

#### Scenario: One finger stays after a pinch
- **WHEN** after a pinch one finger is lifted and the other is moved 50px
- **THEN** the view does not move and nothing is selected

### Requirement: One finger acts as the left button
A tap MUST act as a click and a drag with one finger MUST act as a drag with the left button, so that the rules of `Click`, `Moving the view` and `Long press to edit` apply to a finger as they are, except on Obsidian's mobile app (`A finger does not edit on mobile`).

#### Scenario: Drag the background with a finger
- **WHEN** one finger is put on the background and moved 100px
- **THEN** the view moves 100px

#### Scenario: Tap a node
- **WHEN** a node that is not selected is tapped
- **THEN** that node is selected

### Requirement: Size of touch targets
On Obsidian's mobile app (phones and tablets), where a finger is the main input, the buttons of the panel, the one that opens and collapses it included, MUST be at least 44px square. The area that takes a press on the circle at the right end of a node and on the box of a checkbox MUST be at least 32px square at 100% zoom (it scales with the zoom), while both MUST look the same as on desktop. On desktop the sizes MUST NOT change.

#### Scenario: Panel buttons on a phone
- **WHEN** the panel is opened on a phone
- **THEN** each button of the panel is at least 44px wide and 44px high

#### Scenario: Press near the circle
- **WHEN** on a phone at 100%, the finger lands 12px to the right of the center of the circle of an unfolded node with children
- **THEN** that node is folded

#### Scenario: Desktop
- **WHEN** a map is opened on desktop
- **THEN** the buttons of the panel are 28px square, as before

### Requirement: A finger does not edit on mobile
On Obsidian's mobile app, a finger MUST NOT start editing and MUST NOT move a node. A tap on a selected node without children and a long press MUST do nothing more than select. A drag that starts on a node MUST pan the view like a drag on the background, without selecting that node. A tap MUST still select, fold and unfold, toggle a checkbox, open a link and open the viewer. A mouse or a pen on mobile, and a finger on desktop, MUST behave as before.

#### Scenario: Tap a selected node without children on a phone
- **WHEN** on a phone a node without children is tapped, and tapped again
- **THEN** the node is selected and no input field is shown

#### Scenario: Long press on a phone
- **WHEN** on a phone a finger is held on a node for a second and lifted
- **THEN** the node is selected, no input field is shown and the note is unchanged

#### Scenario: Drag from a node on a phone
- **WHEN** on a phone, with the root selected, a finger is put on the node "Purpose" and moved 100px
- **THEN** the view has moved 100px, the root is still selected, and the note is unchanged

#### Scenario: Tap a selected node with children on a phone
- **WHEN** on a phone a selected node with children is tapped
- **THEN** it is folded

#### Scenario: A finger on desktop
- **WHEN** on desktop a finger is held on a node for 0.5 seconds
- **THEN** editing starts, as with the mouse
