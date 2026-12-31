# pointer-operations Specification

## Purpose
Defines the mouse operations (selecting and folding by click, selecting several nodes, moving by drag and the colors on the way). A click only selects or folds, and a drag becomes a child or a sibling depending on where it is dropped: the same simple rules as FreeMind, so that rearranging the structure causes no hesitation.

## Requirements

### Requirement: Click
Clicking a node that is not selected MUST select it (nothing else happens). Clicking the selected node MUST toggle the folding if it has children (the root too) and start editing if it has none. The cursor on starting to edit is at the end, as with `F2`. Code, quote and table nodes have no children either, so a click while selected MUST start editing (whether they are cut at the configured height or shown in full). A root without children MUST NOT start editing by click (the root is edited only with `F2`). Clicking the circle at the right end of a node with children MUST select that node and toggle its folding, whether it was selected or not. Clicking the mark below a code, quote or table node taller than the configured height MUST select that node and toggle between showing it in full and cutting it at the configured height (editing does not start). Clicking the box of a checkbox MUST select that node and toggle the checkbox without changing the folding. Clicking a link in the text MUST only open the link, without folding or editing. A double click has no special behavior and equals two clicks (a node without children that is not selected is selected and then edited). When several nodes are selected, clicking one of them MUST go back to only that node selected, without changing the folding or starting to edit (clicks on the circle and the checkbox box work after reducing to one).

#### Scenario: Click another node
- **WHEN** a node that is not selected is clicked
- **THEN** that node is selected, the folding state does not change and editing does not start

#### Scenario: Click the selected node
- **WHEN** the selected, unfolded node with children is clicked
- **THEN** that node is folded

#### Scenario: Click the selected root
- **WHEN** the selected, unfolded root is clicked
- **THEN** the root is folded and only the root is shown

#### Scenario: Click the selected node without children
- **WHEN** the selected bullet `- Background`, which has no children, is clicked
- **THEN** editing starts, the input shows `- Background` and the cursor is at the end

#### Scenario: Click the selected table
- **WHEN** the selected table node is clicked
- **THEN** editing of the table starts

#### Scenario: Double click
- **WHEN** a node without children that is not selected is double-clicked
- **THEN** that node is selected and editing starts

#### Scenario: Click the circle
- **WHEN** the circle at the right end of an unfolded node with children that is not selected is clicked
- **THEN** that node is selected and folded

#### Scenario: Click the mark below
- **WHEN** the mark below a code node that is cut at the configured height is clicked
- **THEN** that node is selected, the whole code becomes visible and editing does not start

#### Scenario: Click the box of a checkbox
- **WHEN** the box of an unchecked node is clicked
- **THEN** that node becomes checked and the folding state does not change

#### Scenario: Click one of several selected nodes
- **WHEN** three nodes including an unfolded node with children are selected and that node is clicked
- **THEN** only that node is selected and the folding state does not change

### Requirement: Drop place and result
When a node is dragged and dropped on another node, if it is dropped on the right half of the target, it MUST move to the end of the target's children. Whatever the kinds of the target's children, the place MUST always be the bottom of the children, and the kind MUST change when it cannot be placed there with its kind kept. When it cannot be placed even with a changed kind (code, a quote or a table dropped on a heading that has child headings), it MUST NOT move (and there is no notice). On the left half, it MUST move to the same level as the target, just above it. A drop on itself, on its own descendant, where there is no node, or on the left half of the root MUST do nothing. A kind that does not fit the place is handled by the automatic conversion of `markdown-node-mapping`.

#### Scenario: Drop on the right half
- **WHEN** the node "B" is dragged and dropped on the right half of the node "A", which has two children
- **THEN** "B" becomes the third child of "A"

#### Scenario: Drop on the right half of a heading with child headings
- **WHEN** the bullet "x" is dragged and dropped on the right half of `## Background`, which has text and the child heading `### Child`
- **THEN** "x" goes to the bottom of the children of "Background" (below `### Child`) and becomes a heading

#### Scenario: Drop code that cannot be placed
- **WHEN** a code node is dragged and dropped on the right half of a heading that has child headings
- **THEN** neither the tree nor the file changes and no notice appears

#### Scenario: Drop on the left half
- **WHEN** the node "B" is dragged and dropped on the left half of the node "A"
- **THEN** "B" goes under the same parent as "A", just above "A"

#### Scenario: Drop on the right half of a folded node
- **WHEN** a node is dragged and dropped on the right half of a folded node
- **THEN** the dropped node goes to the end of the target's children and the target unfolds

#### Scenario: Drop where there is nothing
- **WHEN** a node is dragged and dropped on the background where there is no node
- **THEN** neither the tree nor the file changes

#### Scenario: Drop on its own descendant
- **WHEN** a node is dragged and dropped on the right half of its own child
- **THEN** neither the tree nor the file changes

### Requirement: Feedback while dragging
When a drag comes over another node, the color MUST change so that the result of dropping is clear. Over the right half, the right half of the target changes color; over the left half, the top half of the target changes color. The edge of the color MUST be blurred so that it changes gradually. Targets where dropping changes nothing (the right half of the parent whose last child is already the dragged node, the left half of the sibling just below) MUST change color the same way. Over itself, its own descendants, the left half of the root and the right half of a node that cannot have children, the color MUST NOT change.

#### Scenario: Over the right half
- **WHEN** the pointer of a drag is over the right half of another node
- **THEN** the right half of that node changes color and the edge fades gradually

#### Scenario: Over the left half
- **WHEN** the pointer of a drag is over the left half of another node
- **THEN** the top half of that node changes color

#### Scenario: Over its own descendant
- **WHEN** the pointer of a drag is over a descendant of the dragged node
- **THEN** no node changes color

#### Scenario: The only child to the right half of its parent
- **WHEN** "B" is the only child of the node "A" and "B" is dragged over the right half of "A"
- **THEN** the right half of "A" changes color, and dropping changes neither the tree nor the file

### Requirement: Moving the view
Dragging the background and the wheel MUST pan the view, and `Ctrl+wheel` MUST zoom. A click during which the pointer moved only slightly over a node MUST be treated as a click, not a drag.

#### Scenario: A click that moved slightly
- **WHEN** the button is pressed over a node, moved only a few pixels and released
- **THEN** the node does not move and it is treated as a click

### Requirement: Clicks that select several nodes
Clicking a node while holding `Ctrl` MUST add it to the selection. If it is already selected it MUST be removed from the selection (not when it is the only one selected). Clicking a node while holding `Shift` MUST select the visible nodes from the first selected node to the clicked node in document order. Neither click MUST change the folding or checkboxes. The root does not join a multiple selection. On macOS, `Cmd` can be used instead of `Ctrl`.

#### Scenario: Add with Ctrl+click
- **WHEN** "A" is selected and "D", somewhere apart, is clicked while holding `Ctrl`
- **THEN** the two nodes "A" and "D" are selected

#### Scenario: Remove with Ctrl+click
- **WHEN** "A" and "D" are selected and "A" is clicked while holding `Ctrl`
- **THEN** only "D" is selected

#### Scenario: Select a range with Shift+click
- **WHEN** of the siblings "A", "B", "C", "D", "A" is selected and "C" is clicked while holding `Shift`
- **THEN** the three nodes "A", "B" and "C" are selected

### Requirement: Dragging several nodes
When several nodes are selected and one of them is dragged, all the selected nodes MUST move with their children. When both a parent and its child are selected, the child moves with the parent. The rules for the drop place and the result are the same as for one node, and the moved nodes MUST keep their document order among themselves. They MUST NOT be droppable on the selected nodes or their descendants. One "Undo" MUST revert all of it. While dragging, the number of nodes being moved is indicated.

#### Scenario: Drop two on the right half
- **WHEN** the siblings "B" and "C" are selected and "B" is dragged and dropped on the right half of "A", which has one child
- **THEN** the children of "A" are the original child, "B", "C", in that order

#### Scenario: Drop two on the left half
- **WHEN** the siblings "C" and "D" are selected and "D" is dragged and dropped on the left half of "A"
- **THEN** under the same parent as "A", they are in the order "C", "D", "A"

#### Scenario: Undo
- **WHEN** after two nodes were moved by drag, `Ctrl+Z` is pressed once
- **THEN** both return to their places and the file is exactly as before the move

### Requirement: Right-click menu
Right-clicking a node MUST select that node and open a menu. The menu MUST show add child node, add sibling node, edit, fold (unfold), cut, copy, paste, bold, italic, highlight, export (PNG), export (PDF) and delete. The two export items MUST read "Export whole map" on the root and "Export branch" on other nodes (`Exported range and look` in `export`). The results of cut, copy and paste MUST be the same as `Ctrl+X`, `Ctrl+C` and `Ctrl+V` (paste adds as children of the right-clicked node). Bold, italic and highlight MUST toggle the whole text of the node (`Whole-text formatting` in `markdown-node-mapping`). Items that cannot be done are not shown: the root does not show add sibling, cut, delete, bold, italic or highlight; a node without children does not show fold; code, quotes and tables do not show add child, paste, bold, italic or highlight. When several nodes are selected and one of them is right-clicked, the selection MUST stay, only cut, copy, bold, italic, highlight and delete MUST be shown (no export), and they MUST act on all the selected nodes. A format on several nodes MUST be set on all if even one node lacks it, and removed from all if all have it (code, quotes, tables and nodes without text are not counted and not changed). One "Undo" MUST revert it. When a node that is not selected is right-clicked, only that node is selected. The menu has no item for changing the kind.

#### Scenario: Copy and paste
- **WHEN** a node with children is right-clicked and "Copy" is chosen, then another node is right-clicked and "Paste" is chosen
- **THEN** the copied node is added with its children at the end of the children of the second node

#### Scenario: Cut
- **WHEN** a node is right-clicked and "Cut" is chosen
- **THEN** that node disappears with its children, its Markdown is on the clipboard and `Ctrl+Z` brings it back

#### Scenario: Right-click with several selected
- **WHEN** three nodes are selected and one of them is right-clicked
- **THEN** all three stay selected and the menu shows only cut, copy, bold, italic, highlight and delete

#### Scenario: Root
- **WHEN** the root is right-clicked
- **THEN** the menu does not show cut, delete, bold, italic or highlight

#### Scenario: Bold
- **WHEN** the bullet `- Background` is right-clicked and "Bold" is chosen
- **THEN** that line of the file becomes `- **Background**`. Choosing it again returns it to `- Background`

#### Scenario: Make several nodes bold
- **WHEN** a bold node and a non-bold node are selected, one of them is right-clicked and "Bold" is chosen
- **THEN** both become bold, and one `Ctrl+Z` reverts it

#### Scenario: Table
- **WHEN** a table node is right-clicked
- **THEN** the menu does not show add child node, paste, bold, italic or highlight

#### Scenario: Export items
- **WHEN** the root is right-clicked, and then a heading is right-clicked
- **THEN** the menu of the root has "Export whole map (PNG)" and "Export whole map (PDF)", and the menu of the heading has "Export branch (PNG)" and "Export branch (PDF)"

### Requirement: Right-click menu while editing
Right-clicking the input while editing MUST open a menu for the text of the input, with editing continuing. The menu MUST show cut, copy, paste, bold, italic, highlight, inline code, delete and select all. When no range is selected, everything except "Paste" and "Select all" MUST be shown disabled. When a range is selected, "Paste" MUST be shown disabled. Paste MUST insert the text of the clipboard at the cursor (in a one-line input, line breaks become spaces). Cut MUST put the selected text on the clipboard and remove it, copy MUST put it on the clipboard, and delete MUST remove it. Bold, italic, highlight and inline code MUST toggle the format of the selected range (`Range formatting` in `markdown-node-mapping`). While editing a code block or the root (the file name), bold, italic, highlight and inline code MUST NOT be shown. They are shown while editing tables and quotes. Whether the menu is opened, an item chosen, or it is closed without choosing, the edit MUST be neither committed nor cancelled, and focus MUST return to the input. A right-click MUST NOT change the selected range.

#### Scenario: Make a range bold
- **WHEN** the node `- Background and purpose` is edited, "purpose" is selected and right-clicked, and "Bold" is chosen
- **THEN** the input becomes `- Background and **purpose**` and editing continues. Committing with `Enter` makes that line of the file `- Background and **purpose**`

#### Scenario: Cut
- **WHEN** while editing, "purpose" is selected and right-clicked, and "Cut" is chosen
- **THEN** "purpose" disappears from the input, "purpose" is on the clipboard and editing continues

#### Scenario: Delete
- **WHEN** while editing, "purpose" is selected and right-clicked, and "Delete" is chosen
- **THEN** "purpose" disappears from the input and the clipboard does not change

#### Scenario: Nothing selected
- **WHEN** while editing, a right-click is made without selecting a range
- **THEN** the menu opens, but only "Paste" and "Select all" are enabled

#### Scenario: Paste
- **WHEN** with "purpose" on the clipboard, while editing, the cursor is placed at the end of `- Background and ` and right-clicked, and "Paste" is chosen
- **THEN** the input becomes `- Background and purpose` and editing continues

#### Scenario: Paste while a range is selected
- **WHEN** while editing, text is selected and right-clicked
- **THEN** "Paste" is shown disabled

#### Scenario: Select all
- **WHEN** while editing, a right-click is made and "Select all" is chosen
- **THEN** all the text of the input is selected

#### Scenario: Code block
- **WHEN** a code block is edited, and text is selected and right-clicked
- **THEN** the menu does not show bold, italic, highlight or inline code

#### Scenario: Close without choosing
- **WHEN** while editing, the menu is opened with a right-click and closed without choosing anything
- **THEN** editing continues, and the text of the input and the selected range are as they were

### Requirement: Clicking a thumbnail
Clicking the thumbnail of an image or video MUST select that node and open the modal for enlarged viewing (`Modal for enlarged viewing` in `media`). Clicking the thumbnail of the selected node MUST NOT fold, unfold or edit. A drag that starts on a thumbnail MUST be treated as a drag of the node.

#### Scenario: Thumbnail of the selected node
- **WHEN** a node without children is selected and then its thumbnail is clicked
- **THEN** the modal opens and editing does not start

#### Scenario: Drag from a thumbnail
- **WHEN** a thumbnail is pressed, moved to the right half of another node and released
- **THEN** the node moves to the end of that node's children and the modal does not open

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

### Requirement: Long press to edit
Pressing a node with the left button and waiting about 0.5 seconds without moving MUST start editing. It MUST start on a node with children and on a node that is not selected too (that node is selected first). On starting, the whole text without the marker (`## `, `- `, `3. `, `- [ ] `) MUST be selected. When the text is empty, the cursor MUST be placed after the marker. For code, quotes and tables, the multi-line input MUST open with everything selected. When the button is released afterwards, the selected range MUST stay and the folding MUST NOT toggle.

Moving 6px or more before 0.5 seconds pass MUST make it a drag (editing does not start). Releasing before 0.5 seconds pass MUST make it a click (as in `Click`). The root (the file name) MUST NOT start editing by long press (only with `F2`). A long press over the circle at the right end or the box (checkbox), with `Shift` or `Ctrl` held, or during a presentation MUST NOT start editing. A long press over a link or a thumbnail MUST start editing, without opening the link or the modal.

#### Scenario: Long press a node with children
- **WHEN** the unfolded bullet `- Background`, which has children, is pressed and held for 0.5 seconds
- **THEN** editing starts, the input shows `- Background` and `Background` is selected. Releasing the button does not fold it

#### Scenario: Long press a heading
- **WHEN** the heading `## Purpose`, which is not selected, is long-pressed
- **THEN** that heading is selected and editing starts, the input shows `## Purpose` and `Purpose` is selected

#### Scenario: Type right away
- **WHEN** `- Background` is long-pressed to start editing, `Reason` is typed and `Enter` is pressed
- **THEN** that line of the file becomes `- Reason`

#### Scenario: A node with a checkbox
- **WHEN** the text of `- [ ] Read the materials` is long-pressed
- **THEN** the input shows `- [ ] Read the materials` and `Read the materials` is selected

#### Scenario: Long press a table
- **WHEN** a table node is long-pressed
- **THEN** editing of the table starts with everything selected

#### Scenario: Moving makes it a drag
- **WHEN** a node is pressed, moved at once to the right half of another node, and released after waiting 1 second
- **THEN** editing does not start and the node moves to the end of that node's children

#### Scenario: A short click
- **WHEN** the selected, unfolded node with children is clicked with a quick release
- **THEN** it is folded as before and editing does not start

#### Scenario: Root
- **WHEN** the root is long-pressed
- **THEN** editing does not start

#### Scenario: Over a link
- **WHEN** the link text of the node `- [[Plan memo]]` is long-pressed
- **THEN** the link does not open, editing starts and `[[Plan memo]]` is selected

### Requirement: Back and forward buttons of the mouse
When the "back" or "forward" button of the mouse is pressed over the map, Mind Sweeper MUST NOT pan the view, MUST NOT change the selection or the editing, and MUST NOT block the normal behavior of that button (Obsidian's "back" and "forward" work the same as in the Markdown view). During a presentation, the "back" and "forward" buttons MUST do nothing (the view does not pan and no other note opens).

#### Scenario: Back from a link target
- **WHEN** a link is clicked in the map, another note opens as a map, and the "back" button of the mouse is pressed over the map
- **THEN** the original note opens

#### Scenario: The view does not move
- **WHEN** the "back" button is held on the background of the map and the pointer is moved
- **THEN** the view does not pan

#### Scenario: During a presentation
- **WHEN** the "back" button is pressed over the map during a presentation
- **THEN** the presentation of the same note continues

### Requirement: Cursor when editing a comment, and the range selected by long press
On a comment node, and on an item or heading whose text is only a comment, the cursor on starting to edit MUST be placed at the end of the content without the markers and the surrounding whitespace (just before the closing marker). When started by `Long press to edit`, only the content without the markers MUST be selected (unlike "everything selected" for code, quotes and tables). The input MUST still show the markers.

#### Scenario: Start with F2
- **WHEN** the comment node `<!-- fix later -->` is selected, `F2` is pressed, ` on` is typed right away and `Enter` is pressed
- **THEN** the line of the file becomes `<!-- fix later on -->`

#### Scenario: A multi-line comment
- **WHEN** a comment node of the three lines `<!--`, `draft`, `-->` is put into editing with `F2`
- **THEN** the cursor is right after `draft`

#### Scenario: Start by long press
- **WHEN** the comment node `%% private %%` is long-pressed to start editing, `public` is typed and `Enter` is pressed
- **THEN** only `private` was selected in the input, and the line of the file becomes `%% public %%`

#### Scenario: An item whose text is only a comment
- **WHEN** the bullet `- <!-- memo for the item -->` is long-pressed
- **THEN** the input shows `- <!-- memo for the item -->` and only `memo for the item` is selected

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

### Requirement: Momentum after a fast swipe
On Obsidian's mobile app, when a finger that is panning the view is lifted while still moving at 300px per second or faster, the view MUST keep moving in the same direction and slow down gradually until it stops. Lifted while moving more slowly, or after it has stopped, it MUST leave the view where it is. Putting a finger on the map MUST stop the movement at once. The mouse, a pen on any device and a finger on desktop MUST NOT have momentum, and neither does anything when animation is off.

#### Scenario: Flick the background on a phone
- **WHEN** on a phone a finger moves 200px to the right over the background in 0.1 seconds and is lifted without stopping
- **THEN** the view keeps moving to the right after the finger is lifted, more and more slowly, and stops within a second

#### Scenario: Slow swipe on a phone
- **WHEN** on a phone a finger moves 200px over the background in 2 seconds and is lifted
- **THEN** the view has moved 200px and does not move after the finger is lifted

#### Scenario: Stop before lifting
- **WHEN** on a phone a finger moves fast over the background, stays still for 0.2 seconds and is lifted
- **THEN** the view does not move after the finger is lifted

#### Scenario: Touch while the view is still moving
- **WHEN** on a phone the view is still moving after a flick and a finger is put on the map
- **THEN** the view stops there

#### Scenario: Flick with a pen on a tablet
- **WHEN** on a tablet a pen moves 200px to the right over the background in 0.1 seconds and is lifted without stopping
- **THEN** the view has moved 200px and does not move after the pen is lifted

#### Scenario: Drag with the mouse
- **WHEN** on desktop the background is dragged fast with the mouse and released
- **THEN** the view does not move after the button is released

### Requirement: Momentum after a fast pinch
On Obsidian's mobile app, when a pinch ends while the zoom is still changing fast (by 8% or more in 0.1 seconds), the zoom MUST keep changing in the same direction around the point where the fingers were, slow down gradually and stop. It MUST NOT go beyond the zoom limits (20% to 250%) and MUST NOT add more than about a sixth to the zoom. A pinch that ends slowly, or after the fingers have stopped, MUST leave the zoom where it is. Two fingers that only pan MUST NOT have momentum.

#### Scenario: Fast pinch out on a phone
- **WHEN** on a phone two fingers spread from 100px to 200px apart in 0.1 seconds and are lifted without stopping
- **THEN** the zoom keeps growing a little after the fingers are lifted, more and more slowly, and stops

#### Scenario: Slow pinch on a phone
- **WHEN** on a phone two fingers spread from 100px to 200px apart in 2 seconds and are lifted
- **THEN** the zoom is twice what it was and does not change after the fingers are lifted

#### Scenario: Fast pinch at the limit
- **WHEN** on a phone at 240% two fingers spread fast and are lifted
- **THEN** the zoom stops at 250%

### Requirement: Right-click menu on the background
Right-clicking the background of the map (neither a node nor the input field) MUST open a menu with these items in this order: "Undo", "Redo", "Search", "Start presentation mode", "Expand all", "Collapse all", "Fit to view" and "Open as Markdown". The last six MUST do what the header buttons of the same names do, and MUST come in the order of the header. The right-click MUST NOT change the selection. During a presentation the menu MUST NOT be shown.

#### Scenario: Items of the menu
- **WHEN** the background is right-clicked
- **THEN** a menu opens with "Undo", "Redo", "Search", "Start presentation mode", "Expand all", "Collapse all", "Fit to view" and "Open as Markdown", in this order

#### Scenario: Collapse all from the menu
- **WHEN** the background is right-clicked and "Collapse all" is chosen
- **THEN** every node below the root is folded

#### Scenario: The selection stays
- **WHEN** a node is selected and the background is right-clicked
- **THEN** the same node stays selected

#### Scenario: During a presentation
- **WHEN** the background is right-clicked during a presentation
- **THEN** no menu is shown

### Requirement: Undo and redo in the background menu
"Undo" and "Redo" in the menu of the background MUST do what `Ctrl+Z` and `Ctrl+Shift+Z` do. Each MUST be shown disabled when there is nothing to undo or nothing to redo. An input in progress MUST be committed before the menu opens. The menu of a node (`Right-click menu`) MUST NOT have "Undo" or "Redo".

#### Scenario: Nothing to undo
- **WHEN** a note is opened and the background is right-clicked before anything is changed
- **THEN** "Undo" and "Redo" are disabled

#### Scenario: Undo and redo from the menu
- **WHEN** a node is deleted, the background is right-clicked and "Undo" is chosen, and then the background is right-clicked and "Redo" is chosen
- **THEN** the first choice brings the node back and the second removes it again

#### Scenario: An input in progress
- **WHEN** the text of a node is being changed, the background is right-clicked and "Undo" is chosen
- **THEN** the node has the text from before the change

#### Scenario: The menu of a node
- **WHEN** a node is right-clicked
- **THEN** its menu has neither "Undo" nor "Redo"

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

### Requirement: The mark of a lifted node ends when the view pans
On Obsidian's mobile app, a node that a finger or a pen has lifted (`Menu from a long press of a finger`) and that cannot be moved (the root) MUST lose its mark as soon as the finger moves and the view starts to pan. The mark MUST NOT come back when the finger is lifted.

#### Scenario: The root held and then moved
- **WHEN** on a phone a finger is held on the root for 0.6 seconds and then moved 80px
- **THEN** the view pans, and the root is no longer marked as lifted while the finger is still down

#### Scenario: The finger is lifted after the pan
- **WHEN** on a phone a finger is held on the root for 0.6 seconds, moved 80px and lifted
- **THEN** the root is not marked as lifted, and no menu is shown

### Requirement: The label of a file drag chooses the place by touch
While a file of the vault is dragged over the map on Obsidian's mobile app, the label that Obsidian shows above the finger MUST choose the place, by the same rule as the label of a carried node ("The label of a touch drag chooses the place of the drop"). The color of the target MUST show through the label. When that label cannot be read, the point under the finger MUST choose, as on desktop.

#### Scenario: The label on the left half of a node
- **WHEN** on a phone a note is dragged from Obsidian's file list until the label covers the left half of `- Materials`, while the finger is below it
- **THEN** the top half of `Materials` changes color, and a drop adds the node just above `Materials`

#### Scenario: The label on the right half of a node
- **WHEN** on a tablet the left edge of the label is in the right half of `- Materials`
- **THEN** the right half of `Materials` changes color, and a drop adds the node at the end of its children
