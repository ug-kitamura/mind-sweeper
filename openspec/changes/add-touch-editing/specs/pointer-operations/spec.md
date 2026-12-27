## ADDED Requirements

### Requirement: Edit button on mobile
On Obsidian's mobile app (a phone or a tablet) the map MUST show an "Edit" button at the bottom left, joined to the right of "Undo" and "Redo" with no gap, so the three read as one block. It MUST act on the selected node as `F2` does. Pressing it MUST NOT pan the view or change the selection by itself. It MUST NOT be shown during a presentation, and MUST NOT exist on desktop.

#### Scenario: Edit the selected node on a phone
- **WHEN** on a phone a node is tapped and "Edit" is pressed
- **THEN** the input field of that node is shown with its text

#### Scenario: One block of three
- **WHEN** a map is opened on a phone or a tablet
- **THEN** "Undo", "Redo" and "Edit" stand in this order on one line with no gap between them

#### Scenario: During a presentation
- **WHEN** a presentation is started on a tablet
- **THEN** the button is not shown

#### Scenario: Desktop
- **WHEN** a map is opened on desktop
- **THEN** there is no such button

### Requirement: Edit button during an input
While an input field is shown, "Edit" MUST be marked as on, and pressing it MUST commit the input like `Enter`. Pressing it MUST NOT take the focus out of the input field by itself.

#### Scenario: Commit with the button
- **WHEN** on a phone the text of a node is being changed and "Edit" is pressed
- **THEN** the input field closes and the node has the new text

### Requirement: Room for the on-screen keyboard
While an input field is shown and the on-screen keyboard covers the lower part of the map, the node being edited MUST be moved into the part of the map that is still visible above the keyboard. When the keyboard goes away the view MUST NOT jump back.

#### Scenario: The keyboard covers the node
- **WHEN** on a phone a node in the lower half of the map is edited and the on-screen keyboard covers the lower half
- **THEN** the view moves up until the node is above the keyboard

### Requirement: Bottom buttons stay clear of Obsidian's navigation bar
On a phone, when Obsidian's own navigation bar floats over the bottom of the map's pane, the "Undo", "Redo" and "Edit" buttons and the messages MUST be shown above that bar, by as much as the bar covers. When the bar is hidden or not there (while the on-screen keyboard is open, on a tablet, on desktop) they MUST sit at their usual distance from the bottom of the pane.

#### Scenario: The bar floats over the pane
- **WHEN** a map is opened on a phone and Obsidian's navigation bar covers the lowest 85px of the pane
- **THEN** the three buttons at the bottom left are 85px higher than usual, none of them is under the bar, and each can be pressed

#### Scenario: The bar is hidden
- **WHEN** Obsidian hides its navigation bar
- **THEN** the buttons come back down to their usual place

#### Scenario: A tablet
- **WHEN** a map is opened on a tablet, where Obsidian shows no such bar
- **THEN** the buttons are at their usual place

### Requirement: Menu from a long press of a finger
On Obsidian's mobile app, a finger or a pen held on a node for 0.5 seconds without moving MUST lift it (the node is marked), and lifting the finger then, without having moved, MUST open the menu of that node at the finger, as a right-click there does. A finger that has moved MUST NOT open a menu, wherever it is lifted. A finger held on the background MUST open the menu of the whole map. The system's own menu MUST NOT be shown. A mouse on a tablet MUST behave as on desktop.

#### Scenario: A long press on a node
- **WHEN** on a phone one node is selected, and a finger is held on another node for 0.6 seconds and lifted without moving
- **THEN** the menu of the node under the finger opens (with "Add child node" and "Delete"), and that node is selected

#### Scenario: Still holding
- **WHEN** on a phone a finger has been held on a node for a second and is still down
- **THEN** the node is marked as lifted and no menu is shown yet

#### Scenario: The root
- **WHEN** on a phone a finger is held on the root for 0.6 seconds and lifted without moving
- **THEN** the menu of the root opens

#### Scenario: A long press on the background
- **WHEN** on a phone a finger is held on the background without moving
- **THEN** the menu of the whole map opens (with "Undo" and "Redo") and the selection stays

#### Scenario: The finger moved
- **WHEN** on a phone a finger is held on a node for 0.6 seconds, moved, and lifted
- **THEN** no menu is shown

#### Scenario: A mouse on a tablet
- **WHEN** on a tablet a node is right-clicked with a mouse
- **THEN** the node menu opens

### Requirement: Moving a node by a long press on mobile
On Obsidian's mobile app, a node other than the root that a finger or a pen has lifted (held for 0.5 seconds) and then moves MUST be carried, and a drop MUST do what it does on desktop (on the right half of a node: its last child; on the left half: just above it), marked the same way. The label of the carried node MUST be shown above the finger and a little to its left, not under it. Moving before 0.5 seconds have passed MUST pan the view, and the root MUST pan it after the hold too.

#### Scenario: Drop above a node
- **WHEN** on a phone a finger is held on a node for 0.6 seconds, moved until the label lies on the left half of the sibling above it, and lifted
- **THEN** the node is just above that sibling, it is selected, and no menu is shown

#### Scenario: Drop as a child
- **WHEN** on a phone a finger is held on a node for 0.6 seconds, moved until the label lies on the right half only of another node, and lifted
- **THEN** the node is the last child of that node

#### Scenario: The label
- **WHEN** a node is being carried by a finger away from the edges of the map
- **THEN** the lower edge of its label is 12px above the finger and its middle is 24px to the left of the finger

#### Scenario: Moved too early
- **WHEN** on a phone a finger lands on a node and moves 60px after 0.2 seconds
- **THEN** the view has moved 60px and no node is dragged

### Requirement: The label of a touch drag chooses the place of the drop
The finger hides what is under it, so while a finger or a pen carries a node on Obsidian's mobile app the label MUST choose the place, not the point under the finger: a node whose frame the label's frame overlaps takes the drop, as a child when the label covers its right half only, and just above it when the label covers its left half. Of several nodes under the label, the one at its left end MUST be chosen. The marks MUST be those of desktop, and MUST show through the label.

#### Scenario: The label on the right half of a node
- **WHEN** on a phone a node is carried until the left edge of its label is in the right half of the node "Purpose", while the finger is below "Purpose"
- **THEN** "Purpose" is marked as on desktop for a drop as its child, and the label shows only the name of the carried node

#### Scenario: The label on the left half of a node
- **WHEN** the label is moved until it covers the left half of a sibling
- **THEN** that sibling is marked for a drop just above it

#### Scenario: The label on several nodes
- **WHEN** the left edge of the label is in the right half of "Purpose" and the rest of the label lies on children of "Purpose"
- **THEN** "Purpose" is the one marked

#### Scenario: The label on nothing
- **WHEN** the label lies on no node, whatever is under the finger
- **THEN** no node is marked

#### Scenario: The mouse on desktop
- **WHEN** a node is dragged with the mouse on desktop
- **THEN** the label is at the lower right of the pointer, and the node under the pointer takes the drop

### Requirement: The label of a touch drag follows the zoom
While a finger or a pen carries a node on Obsidian's mobile app, its label MUST be drawn at the zoom of the map, as the nodes are (half as large at 50%, twice as large at 200%), and MUST be at most 180px wide on screen at any zoom, with its name cut. Its distance from the finger MUST NOT change with the zoom. The label of the mouse on desktop keeps its size at any zoom.

#### Scenario: Zoomed in
- **WHEN** on a phone the map is at 200% and a node is carried by a finger
- **THEN** its label is twice as high as at 100%, at most 180px wide, and its lower edge is 12px above the finger

#### Scenario: Zoomed out
- **WHEN** the map is at 50% and a node is carried by a finger
- **THEN** its label is half as high as at 100%

### Requirement: A finger that only slipped moves nothing
At the start of a touch drag the label already lies near the neighbors of the carried node. Until the finger has gone 24px from where it landed, the label MUST NOT choose a place, so that a finger lifted there moves nothing; after that it chooses for the rest of the drag, also when the finger comes back.

#### Scenario: Lifted after a slip
- **WHEN** on a phone a finger is held on a node for 0.6 seconds, moves 10px and is lifted
- **THEN** no node was marked, the note is unchanged and the label goes back to the node

### Requirement: A touch drag that ends on nothing
On Obsidian's mobile app, when a carried node is dropped while its label chooses no place that can take it (the background, the node itself or one of its descendants, the left half of the root, the right half of code, a quote or a table), nothing MUST change, and the label MUST go back to the node and disappear (at once when animation is off). A second finger landing during the hold or the drag MUST cancel it: nothing moves and the selection is as it was before the first finger landed.

#### Scenario: Dropped on the background
- **WHEN** on a phone a node is dragged by a finger onto the background and the finger is lifted
- **THEN** the note is unchanged, the label goes back to the node and disappears, and no menu is shown

#### Scenario: A second finger
- **WHEN** on a phone a node is being dragged by a finger and a second finger lands
- **THEN** the label disappears, the note is unchanged and the selection is as before

### Requirement: The view scrolls at the edges during a touch drag
While a finger carries a node within 56px of an edge of the map, the view MUST scroll toward what lies beyond that edge at one constant speed (260px per second), so that a node is not carried away. It MUST stop when the finger leaves the edge or is lifted, and the place that would take the drop MUST follow the map as it moves. A finger that only pans MUST NOT scroll the view this way.

#### Scenario: At the right edge
- **WHEN** on a phone a node is carried by a finger to 20px from the right edge of the map and held there for a second
- **THEN** the view has moved about 260px to the left, at the same speed in the second half of that second as in the first

#### Scenario: Back from the edge
- **WHEN** the finger then moves back to the middle of the map
- **THEN** the view stops

## MODIFIED Requirements

### Requirement: A finger does not edit on mobile
On Obsidian's mobile app, a finger or a pen MUST NOT start editing. A tap on a selected node without children and a long press MUST NOT edit. A drag that starts on a node before it has been held for 0.5 seconds MUST pan the view like a drag on the background, without selecting or moving that node. A tap MUST still select, fold and unfold, toggle a checkbox, open a link and open the viewer. A mouse on mobile, and a finger or a pen on desktop, MUST behave as before.

#### Scenario: Tap a selected node without children on a phone
- **WHEN** on a phone a node without children is tapped, and tapped again
- **THEN** the node is selected and no input field is shown

#### Scenario: Long press on a phone
- **WHEN** on a phone a finger is held on a node for a second and lifted
- **THEN** the node is selected, its menu is shown, no input field is shown and the note is unchanged

#### Scenario: Drag from a node on a phone
- **WHEN** on a phone, with the root selected, a finger is put on the node "Purpose" and moved 100px
- **THEN** the view has moved 100px, the root is still selected, and the note is unchanged

#### Scenario: Tap a selected node with children on a phone
- **WHEN** on a phone a selected node with children is tapped
- **THEN** it is folded

#### Scenario: A pen on a tablet
- **WHEN** on a tablet a node without children is tapped twice with a pen, and then the pen is dragged from a node at once
- **THEN** no input field is shown, no node has moved, and the view has panned

#### Scenario: A finger on desktop
- **WHEN** on desktop a finger is held on a node for 0.5 seconds
- **THEN** editing starts, as with the mouse
