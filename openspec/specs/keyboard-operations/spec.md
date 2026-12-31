# keyboard-operations Specification

## Purpose
Defines the key operations on the map (moving with arrows, adding nodes, editing with markers, deleting, reordering, chunking up and down, toggling checkboxes, the key that opens the menu, copy, cut and paste, selecting several nodes). With the same feel as FreeMind, the structure of a text can be rearranged with the keyboard alone.

## Requirements

### Requirement: Right arrow
`→` MUST act as follows depending on the state of the selected node. If it is folded, it only unfolds and the selection does not move. A code, quote or table node cut at the configured height is only shown in full and the selection does not move. If it is unfolded and has children, the selection moves to the child that is vertically nearest on the screen. If it has no children (including code, quotes and tables shown in full), the whole view scrolls to the right (the map moves left).

#### Scenario: A folded node
- **WHEN** a folded node is selected and `→` is pressed
- **THEN** the node unfolds and the selection stays on the same node

#### Scenario: An unfolded node
- **WHEN** an unfolded node with five children is selected and `→` is pressed
- **THEN** the child whose vertical position is nearest is selected

#### Scenario: A leaf node
- **WHEN** a node without children is selected and `→` is pressed
- **THEN** the selection does not move and the view scrolls to the right

#### Scenario: Tall code
- **WHEN** a code node cut at the configured height is selected and `→` is pressed
- **THEN** the whole code becomes visible and the selection stays on the same node

### Requirement: Left arrow
`←` MUST move the selection to the parent of the selected node. The folding state does not change. When the root is selected, the whole view scrolls to the left.

#### Scenario: To the parent
- **WHEN** a third-level node is selected and `←` is pressed
- **THEN** its second-level parent is selected

#### Scenario: Root
- **WHEN** the root is selected and `←` is pressed
- **THEN** the selection does not move and the view scrolls to the left

### Requirement: Up and down arrows
`↑` and `↓` MUST move the selection to the node of the same level directly above or below among the visible nodes. It moves even when the parent differs. When no node of the same level is visible in the branch directly above or below (the branch is shallow, or folded), it moves to the deepest visible node of that branch. When there is nowhere to move, the whole view scrolls up or down.

#### Scenario: To a sibling
- **WHEN** a node with a sibling above is selected and `↑` is pressed
- **THEN** the sibling just above is selected

#### Scenario: Across parents
- **WHEN** the first child of a parent is selected and `↑` is pressed, and the sibling just above the parent is unfolded and has children
- **THEN** the last child of the sibling just above the parent is selected

#### Scenario: The branch above is folded
- **WHEN** the first child of a parent is selected and `↑` is pressed, and the sibling just above the parent is folded
- **THEN** the folded sibling just above the parent is selected

#### Scenario: The branch above is shallow
- **WHEN** the first child of a parent is selected and `↑` is pressed, and the sibling just above the parent has no children
- **THEN** the sibling just above the parent is selected

#### Scenario: The top row
- **WHEN** a node in the top row is selected and `↑` is pressed
- **THEN** the selection does not move and the view scrolls up

### Requirement: Adding nodes
`Enter` MUST create an empty node just below the selected node at the same level and start editing. `Shift+Enter` creates it just above. `Tab` and `Insert` create an empty node at the end of the children of the selected node and start editing. Code, quotes and tables cannot have children, so `Tab` and `Insert` while one is selected MUST do nothing (no notice either). The input of a new node MUST already contain the marker of the decided kind (`- `, `3. `, `## `, `- [ ] `; text has no marker). Pressing `Esc` while editing a new node MUST leave it as if the node was never created. Committing with `Enter` or `Tab` while the input has only the marker MUST create an empty node with only the marker. Committing with `Enter` or `Tab` while the input is completely empty (text) MUST create a text node with the placeholder text `...`. Leaving the edit by clicking elsewhere while the input is empty or has only the marker MUST leave it as if the node was never created.

#### Scenario: Add a sibling and commit
- **WHEN** a node is selected, `Enter` is pressed, text is typed and `Enter` is pressed
- **THEN** a new node is created just below the node that was selected, and it is selected

#### Scenario: Cancel
- **WHEN** a node is selected, `Tab` is pressed, text is typed and then `Esc` is pressed
- **THEN** no new node remains, the file does not change and the original node is selected

#### Scenario: Add a child to a folded node
- **WHEN** a folded node is selected and `Tab` is pressed
- **THEN** the node unfolds and an empty node appears in editing at the end of its children

#### Scenario: Commit with only the marker
- **WHEN** a bullet node is selected, `Enter` is pressed, and `Enter` is pressed while the input is still `- `
- **THEN** an empty bullet is created just below and selected, and a line with only `-` is added to the file

#### Scenario: Commit empty text
- **WHEN** a text node is selected, `Enter` is pressed, and `Enter` is pressed without typing anything
- **THEN** a text node `...` is created just below and selected, and a line `...` is added to the file

#### Scenario: Click elsewhere with only the marker
- **WHEN** a bullet node is selected, `Enter` is pressed, and outside the map is clicked while the input is still `- `
- **THEN** no new node remains and the file does not change

#### Scenario: Tab on a table
- **WHEN** a table node is selected and `Tab` is pressed
- **THEN** nothing is added, editing does not start and no notice appears

### Requirement: Starting to edit
On heading, bullet, numbered and text nodes, there MUST be the following two ways to start editing with keys (for clicks, see `pointer-operations`). The input while editing MUST show one line with the leading marker (`## text` for a heading, `- text` for a bullet, `3. text` with the actual number for a numbered item, `- [ ] text` for a checkbox; only the text for text). In every case `Esc` MUST restore the content and leave the edit.

- Typing with the node selected: the marker stays, only the content is replaced by the typed character and editing starts. The cursor is at the end. It starts the same way with IME input
- `F2`: editing starts with the marker and the content as they are, and the cursor at the end

`Backspace` MUST NOT start editing (`Backspace folds or goes to the parent`). While editing, `Enter` commits, `Esc` cancels and `Tab` commits and adds a child. An `Enter` that confirms an IME conversion MUST NOT commit. On committing, if the marker was rewritten, the kind and the place change by the rules of `markdown-node-mapping`. When an existing node is committed with `Enter` or `Tab` with only the marker left, it MUST become an empty node with only the marker. When a text node is committed with `Enter` or `Tab` after being emptied, it MUST become text with the placeholder `...`. Leaving the edit by clicking elsewhere while it is empty or has only the marker MUST restore the content. Editing the root renames the file and has no marker. The root MUST start editing only with `F2` and MUST NOT start when a character is typed (to avoid renaming the file unintentionally).

#### Scenario: Type to replace
- **WHEN** the node `- Background` is selected and "k" is typed
- **THEN** the node goes into editing, the input shows `- k` and the cursor is at the end

#### Scenario: Start typing with an IME
- **WHEN** with a Japanese IME enabled, a node is selected, 「か」 is typed and the conversion is confirmed
- **THEN** the node is in editing and its content is only the marker and the confirmed text, with the first character not missing

#### Scenario: F2
- **WHEN** the node `## Background` is selected and `F2` is pressed
- **THEN** the input shows `## Background` and the cursor is after the last character

#### Scenario: Confirming a conversion
- **WHEN** while editing, a candidate is chosen in the IME and the conversion is confirmed with `Enter`
- **THEN** editing continues and the node is not committed

#### Scenario: Commit without rewriting the marker
- **WHEN** `F2` is pressed on the node `* Background` and `Enter` is pressed without changing anything
- **THEN** the file does not change

#### Scenario: Delete the content and commit
- **WHEN** `F2` is pressed on the node `## Background`, the input is reduced to `## ` and `Enter` is pressed
- **THEN** the node becomes a heading without text and that line of the file becomes `##`

#### Scenario: Delete the content of text and commit
- **WHEN** `F2` is pressed on a text node, the input is emptied and `Enter` is pressed
- **THEN** the text of the node becomes `...` and that line of the file becomes `...`

#### Scenario: Delete the content of text and cancel
- **WHEN** `F2` is pressed on a text node, the input is emptied and `Esc` is pressed
- **THEN** the text of the node is as before and the file does not change

### Requirement: Editing code, quotes and tables
Code, quote and table nodes MUST open a multi-line input with `F2` or `Alt+Enter` and be edited as Markdown. While editing, `Enter` MUST commit, `Alt+Enter` and `Shift+Enter` MUST insert a line break and `Esc` MUST cancel. `Ctrl+Enter` has no role. On these nodes, neither typing a character nor pressing `Backspace` MUST start editing. On Obsidian's mobile app plain `Enter` MUST insert a line break instead of committing.

#### Scenario: Fix a table
- **WHEN** a table node is selected, `F2` is pressed, one cell is rewritten and `Enter` is pressed
- **THEN** the diff of the file is only the corresponding line of that table

#### Scenario: Add a row to a table
- **WHEN** while editing a table, `Alt+Enter` is pressed at the end, one row is written and `Enter` is pressed
- **THEN** the table gains one row and is committed

#### Scenario: Typing on a table
- **WHEN** a table node is selected and a character is typed
- **THEN** the content of the table does not change

#### Scenario: Enter on a phone
- **WHEN** on a phone a quote is being edited, `Enter` is pressed, a second line is written and the "Edit" button is pressed
- **THEN** the quote has two lines and is committed

### Requirement: Delete
`Delete` MUST delete the selected node with its children. When several nodes are selected, all of them MUST be deleted with their children. There MUST be no confirmation, and one "Undo" MUST bring everything back. After deleting, the sibling below is selected, or the sibling above if there is none, or the parent if there is none. The root cannot be deleted.

#### Scenario: Delete with children and undo
- **WHEN** a node with three children is selected, `Delete` is pressed and then `Ctrl+Z` is pressed
- **THEN** the node and its three children return to their place and the file is exactly as before the deletion

#### Scenario: Delete several nodes and undo
- **WHEN** two sibling nodes are selected, `Delete` is pressed and then `Ctrl+Z` is pressed once
- **THEN** both return to their places and the file is exactly as before the deletion

### Requirement: Reordering and changing level
`Ctrl+↑` and `Ctrl+↓` MUST move the selected node one up or down among its siblings. `Ctrl+→` moves the selected node to the end of the children of the sibling just above (chunk down). `Ctrl+←` moves the selected node to be the sibling just below its parent (chunk up). The same node MUST stay selected after the move. On macOS, `Cmd` is used instead of `Ctrl`.

#### Scenario: Chunk down
- **WHEN** the node "B", which has the sibling "A" above it, is selected and `Ctrl+→` is pressed
- **THEN** "B" becomes the last child of "A" and stays selected

#### Scenario: Chunk up
- **WHEN** "B", a child of "A", is selected and `Ctrl+←` is pressed
- **THEN** "B" becomes the sibling just below "A"

#### Scenario: No sibling above
- **WHEN** the first child of a parent is selected and `Ctrl+→` is pressed
- **THEN** nothing changes

### Requirement: Other keys
`Space` MUST toggle the folding of the selected node (the root too). On a code, quote or table node taller than the configured height, it MUST toggle between showing it in full and cutting it at the configured height. `Ctrl+Z` MUST undo, and `Ctrl+Shift+Z` and `Ctrl+Y` MUST redo. Key operations while not editing MUST take priority over Obsidian's assignment for the same key (such as renaming the file with `F2`).

#### Scenario: Space
- **WHEN** an unfolded node with children is selected and `Space` is pressed
- **THEN** the node is folded and the selection stays on the same node

#### Scenario: Space on the root
- **WHEN** the root is selected and `Space` is pressed
- **THEN** the root is folded and only the root is shown. Pressing once more, or pressing `→`, unfolds it

#### Scenario: Priority of F2
- **WHEN** a node is selected in the map and `F2` is pressed
- **THEN** editing of the node starts, not Obsidian's file rename

#### Scenario: Space on a tall table
- **WHEN** a table node taller than the configured height is selected and `Space` is pressed twice
- **THEN** the first press shows the whole table and the second returns it to the configured height

### Requirement: Toggling a checkbox
`Ctrl+L` MUST toggle the checkbox of the selected node. On a node with a checkbox, it swaps unchecked and checked. On a bullet or numbered node without a checkbox, it adds an unchecked checkbox. On headings, text, code, quotes, tables and the root it does nothing. On macOS it is `Cmd+L`.

#### Scenario: Check
- **WHEN** the node `- [ ] Read the materials` is selected and `Ctrl+L` is pressed
- **THEN** the node becomes checked and that line of the file becomes `- [x] Read the materials`

#### Scenario: Give a bullet a checkbox
- **WHEN** the node `- Read the materials` is selected and `Ctrl+L` is pressed
- **THEN** that line of the file becomes `- [ ] Read the materials`

### Requirement: Moving to the first and the last node
`Ctrl+Home` MUST select the root. `Ctrl+End` MUST select the deepest node of the bottom row among the visible nodes (reached by following the last child from the root as long as nodes are unfolded). Both scroll the view until the selected node is visible.

#### Scenario: To the root
- **WHEN** a deep node is selected and `Ctrl+Home` is pressed
- **THEN** the root is selected and visible

#### Scenario: The last one is folded
- **WHEN** `Ctrl+End` is pressed while the last first-level node is folded
- **THEN** that folded node is selected

### Requirement: Key that opens the menu
The application key (`ContextMenu`) and `Shift+F10` MUST open the right-click menu of the selected node next to the node. It MUST open only once, when the key is released. While the key is held (key repeat), nothing MUST open. The opened menu MUST stay open until an item is chosen or outside is clicked, the same as when opened by right-click. When several nodes are selected, the menu that acts on all of them opens. The menu has no item for changing the kind.

#### Scenario: Open with the key
- **WHEN** a node is selected and the application key is pressed and released
- **THEN** exactly one menu for that node opens next to the node and stays open

#### Scenario: Holding the key
- **WHEN** the application key is held down
- **THEN** nothing opens while it is held, and exactly one menu opens when it is released

### Requirement: Scroll step at the edge
When an arrow key has nowhere to move and the view scrolls, the step per press MUST be small (about 24px).

#### Scenario: Right on a leaf
- **WHEN** a node without children is selected and `→` is pressed once
- **THEN** the view scrolls to the right by only about 24px

### Requirement: Copy, cut and paste
While not editing, `Ctrl+C` MUST copy the selected node with its children to the clipboard. `Ctrl+X` MUST copy and then delete, revertible with "Undo". `Ctrl+V` MUST paste the clipboard content at the end of the children of the selected node. The text put on the clipboard, how pasted text is read and how kinds change follow `markdown-node-mapping`. After pasting, the original node MUST stay selected, and it MUST unfold if it was folded. When a code, quote or table node is selected, and when some node cannot be placed (code, a quote or a table pasted on a heading that has child headings), nothing MUST be pasted and no notice shown. Copy and cut with several nodes selected MUST cover all of them, and when both a parent and its child are selected the child MUST be handled once, as part of the parent. `Ctrl+C` with the root selected copies all the nodes of the note. The root cannot be cut. `Ctrl+C`, `Ctrl+X` and `Ctrl+V` while editing MUST remain operations on the text of the input. On macOS, `Cmd` is used instead of `Ctrl`.

#### Scenario: Copy and paste on another node
- **WHEN** the bullet "A", which has two children, is selected and `Ctrl+C` is pressed, then the bullet "B" is selected and `Ctrl+V` is pressed
- **THEN** a copy of "A" and its two children goes to the end of the children of "B", the original "A" remains and "B" stays selected

#### Scenario: Cut and undo
- **WHEN** a node is selected, `Ctrl+X` is pressed and then `Ctrl+Z` is pressed
- **THEN** the node returns to its place and the file is exactly as before the cut

#### Scenario: Cut and paste
- **WHEN** the node "A" is selected and `Ctrl+X` is pressed, then the node "B" is selected and `Ctrl+V` is pressed
- **THEN** "A" disappears from its place and goes to the end of the children of "B"

#### Scenario: Cannot paste on a table
- **WHEN** a table node is selected and `Ctrl+V` is pressed
- **THEN** neither the tree nor the file changes and no notice appears

#### Scenario: Paste while editing
- **WHEN** `Ctrl+V` is pressed while editing a node
- **THEN** the text of the clipboard is inserted at the cursor of the input and no node is added

### Requirement: Keys that select several nodes
`Shift+↑` and `Shift+↓` MUST move to the adjacent node by the same rules as `↑` and `↓` without `Shift`, and keep the node before the move selected too. Going back the way it came MUST remove the node it was on from the selection. When there is nowhere to move, nothing happens. `Shift+→` and `Shift+←` MUST do nothing and not change the selection. When several nodes are selected and a map key other than copy, cut, `Delete`, "Undo", "Redo" and `Shift+arrow` is pressed, the selection MUST go back to only the last selected node before the key acts. `Esc` goes back to only the last selected node. The root does not join a multiple selection.

#### Scenario: Extend downward
- **WHEN** of the siblings "A", "B", "C", "A" is selected and `Shift+↓` is pressed twice
- **THEN** the three nodes "A", "B" and "C" are selected

#### Scenario: Going back removes
- **WHEN** "A" is selected, `Shift+↓` is pressed twice and then `Shift+↑` once
- **THEN** the two nodes "A" and "B" are selected and "C" is removed

#### Scenario: Shift+→
- **WHEN** `Shift+→` is pressed while two nodes are selected
- **THEN** the selection does not change

#### Scenario: Another key returns to one
- **WHEN** the selection is extended from "A" to "B" with `Shift+↓` and `↓` is pressed
- **THEN** only the node after "B" is selected

### Requirement: Moving to the first and the last sibling
While not editing, `Home` MUST select the top node among the siblings that share the parent of the selected node. `End` MUST select the bottom one. It does not move to a node with a different parent. On the root it does nothing. `Home` and `End` while editing MUST remain cursor movement inside the input.

#### Scenario: Home
- **WHEN** the third of five siblings is selected and `Home` is pressed
- **THEN** the first node of the same parent is selected

#### Scenario: End
- **WHEN** the third of five siblings is selected and `End` is pressed
- **THEN** the fifth node of the same parent is selected

#### Scenario: While editing
- **WHEN** `Home` is pressed in the middle of editing a node
- **THEN** the cursor of the input moves to the start of the line and the selected node does not change

### Requirement: Link target suggestions
When `[[` is typed while editing a heading, bullet, numbered or text node, suggestions of the files in the vault (notes, images, videos, PDFs and every other file Obsidian knows) MUST appear just below the `[[`, or above it when there is more room there and the list does not fit below. Every file MUST be shown by its name without the extension, with its folder below the name in small gray letters. A file that is not a note MUST also show its extension in capital letters (such as `PNG`) as a small faint label at the top right of its row; a note has no label. Typing the extension still finds the file. The chosen suggestion MUST have another background color, and moving the mouse over a suggestion MUST choose it. The characters typed next MUST narrow the suggestions. `↑` and `↓` MUST choose a suggestion, and `Enter`, `Tab` or a click on a suggestion MUST insert it ("What a chosen suggestion writes"). Editing MUST continue after that. `Esc` MUST close only the suggestions, and editing MUST continue. No suggestions appear when no file matches, or when a heading (`#`), a block (`^`) or an alias (`|`) is typed. They do not appear when editing the root (the file name) or code, quotes and tables.

#### Scenario: Choose from the suggestions
- **WHEN** while editing a node, `[[Related` is typed, the second suggestion is chosen with `↓` and `Enter` is pressed
- **THEN** `[[Related` is replaced by a link to the second note (such as `[[Related research]]`) and editing continues

#### Scenario: Close the suggestions
- **WHEN** `Esc` is pressed while suggestions are shown
- **THEN** only the suggestions disappear, the text of the input stays and editing continues

#### Scenario: Click a suggestion
- **WHEN** one of the suggestions is clicked
- **THEN** it is inserted and the cursor stays in the input

#### Scenario: A note and an image with the same name
- **WHEN** the vault has `photo.md` and `photo.png` and `[[photo` is typed
- **THEN** two suggestions named `photo` are shown, one without a label and one with the label `PNG`

#### Scenario: Type the extension
- **WHEN** `[[photo.png` or `[[png` is typed
- **THEN** the suggestion `photo` with the label `PNG` is among those shown

### Requirement: Backspace folds or goes to the parent
`Backspace` MUST fold the selected node if it is open, and otherwise move the selection to the parent. "Open" means, for a node with children, not folded, and for a code, quote or table node taller than the configured height, shown in full. On folded nodes and nodes without children, it goes to the parent like `←`. On the root, it folds if open and does nothing if folded. `Backspace` MUST NOT start editing or change the file.

#### Scenario: An open node
- **WHEN** an unfolded node with children is selected and `Backspace` is pressed
- **THEN** the node is folded and the selection stays on the same node

#### Scenario: A folded node
- **WHEN** a folded node is selected and `Backspace` is pressed
- **THEN** the parent node is selected

#### Scenario: A node without children
- **WHEN** a bullet without children is selected and `Backspace` is pressed
- **THEN** the parent node is selected, editing does not start and the file does not change

#### Scenario: Code shown in full
- **WHEN** a tall code node shown in full is selected and `Backspace` is pressed twice
- **THEN** the first press returns the code to the configured height and the second selects the parent node

### Requirement: Bold and italic keys
`Ctrl+B` MUST toggle bold and `Ctrl+I` italic. While not editing, they MUST toggle the whole text of the selected node (all of them when several are selected), with the same result as the same items of the right-click menu. While editing, they MUST toggle the range selected in the input and keep editing. They MUST do nothing when no range is selected while editing, and while editing a code block or the root. They MUST take priority over Obsidian's assignment for the same keys. On macOS they are `Cmd+B` and `Cmd+I`.

#### Scenario: Make a node bold
- **WHEN** the node `- Background` is selected and `Ctrl+B` is pressed
- **THEN** that line of the file becomes `- **Background**`

#### Scenario: Make a range italic while editing
- **WHEN** the node `- Background and purpose` is edited, "purpose" is selected and `Ctrl+I` is pressed
- **THEN** the input becomes `- Background and *purpose*` and editing continues

### Requirement: Search keys
`Ctrl+F` MUST show the search bar. While the search bar is shown, `F3` MUST jump to the next match and `Shift+F3` to the previous one, and `Esc` on the map MUST close the search bar (`Esc` with several nodes selected first reduces the selection to one). They MUST take priority over Obsidian's assignment for the same keys. On macOS it is `Cmd+F`.

#### Scenario: Ctrl+F
- **WHEN** a node is selected in the map and `Ctrl+F` is pressed
- **THEN** the search bar of the map appears, not Obsidian's search

#### Scenario: F3 on the map
- **WHEN** after the search jumped to the first match, the map is clicked and then `F3` is pressed
- **THEN** the search jumps to the next match

### Requirement: Expand all and collapse all are steps of undo
"Expand all" and "Collapse all" MUST each be one step of undo and redo, wherever they are started from. "Undo" of such a step MUST bring back the folds of every node and the selection exactly as they were just before it, and "Redo" MUST bring them back as they were when "Undo" was asked. Neither MUST change the file. In every other respect it is a step like a change of the note (`Keeping the undo history when leaving a note` of `obsidian-integration` included).

#### Scenario: Undo right after collapse all
- **WHEN** on a map where "A" is folded and "B" is unfolded a node inside "B" is selected, "Collapse all" is pressed and then `Ctrl+Z`
- **THEN** "A" is folded, "B" is unfolded, the node inside "B" is selected again, and the file has not changed

#### Scenario: Redo
- **WHEN** after that `Ctrl+Shift+Z` is pressed
- **THEN** every node but the root is folded again and "B" is selected

#### Scenario: Undo right after expand all
- **WHEN** on a map where only "A" is folded "Expand all" is pressed and then `Ctrl+Z`
- **THEN** only "A" is folded

#### Scenario: Wherever it is started
- **WHEN** "Collapse all" is started from the header button, from the menu of the background, from the pane's menu and from the Obsidian command, each followed by "Undo"
- **THEN** each time the folds are as they were before it

#### Scenario: A bulk step after an edit
- **WHEN** the text of a node is changed, "Collapse all" is pressed, and `Ctrl+Z` is pressed twice
- **THEN** after the first press the folds and the selection are as they were before "Collapse all" and the node still has its new text; after the second the node has its old text and the folds are still those

#### Scenario: Several nodes selected
- **WHEN** two nodes deep in the map are selected together, "Collapse all" is pressed and then `Ctrl+Z`
- **THEN** both nodes are selected again

#### Scenario: The file was renamed in between
- **WHEN** "Collapse all" is pressed, the file is renamed, and `Ctrl+Z` is pressed
- **THEN** the folds return and the root still shows the new file name

#### Scenario: Another note in the same tab and back
- **WHEN** "Collapse all" is pressed in the map of note "A", note "B" is opened in the same tab, note "A" is opened again and `Ctrl+Z` is pressed
- **THEN** the folds of "A" are as they were before "Collapse all"

### Requirement: Every fold is a step of undo
Folding or unfolding a node MUST be one step of undo and redo, by whatever means: a click, the fold dot, `Space`, `Backspace`, `→`, the node menu, a touch, a fold asked by Obsidian's outline, and the unfolding of ancestors by a jump (search, a link). "Undo" MUST bring back the folds and the selection as they were just before the step, "Redo" as they were when "Undo" was asked. The file MUST NOT change. The step is kept like a change of the note when the map leaves the note.

#### Scenario: Undo of one fold
- **WHEN** a node inside "A" is selected, "A" is folded with its fold dot and `Ctrl+Z` is pressed
- **THEN** "A" is unfolded, the node inside it is selected again, and the file has not changed

#### Scenario: Redo of one fold
- **WHEN** after that `Ctrl+Shift+Z` is pressed
- **THEN** "A" is folded again and "A" is selected

#### Scenario: Folds after collapse all go back one at a time
- **WHEN** "Collapse all" is pressed, "A" is unfolded, "B" inside "A" is unfolded, and `Ctrl+Z` is pressed three times
- **THEN** after the first press "B" is folded and "A" is still unfolded, after the second "A" is folded too, and after the third the folds are as they were before "Collapse all"

#### Scenario: Every way of folding
- **WHEN** a node is folded with `Space`, with `Backspace`, by a click on the selected node, from the node menu and by a touch on its fold dot, and unfolded with `→`, each followed by `Ctrl+Z`
- **THEN** each time the fold is as it was before

#### Scenario: Folds and edits in order
- **WHEN** a node is renamed, "A" is folded, another node is deleted, and `Ctrl+Z` is pressed three times
- **THEN** the deletion, the fold and the renaming are taken back in this order, one per press

#### Scenario: A jump that unfolds
- **WHEN** "N" is selected, a search jump goes to a hit under two folded ancestors, and `Ctrl+Z` is pressed
- **THEN** both ancestors are folded again and "N" is selected

#### Scenario: A fold made in Obsidian's outline
- **WHEN** the heading "Plan" is folded in Obsidian's outline and `Ctrl+Z` is pressed on the map
- **THEN** "Plan" is unfolded on the map

#### Scenario: A fold after an undo
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, and a node is folded
- **THEN** there is nothing to redo

#### Scenario: Another note in the same tab and back
- **WHEN** "A" is folded in the map of a note, another note is opened in the same tab, the first note is opened again and `Ctrl+Z` is pressed
- **THEN** "A" is unfolded

### Requirement: What is not a step of undo
A fold command that folds or unfolds nothing MUST NOT become a step and MUST leave "Redo" as it is: "Expand all" or "Collapse all" on a map that is already so, a jump whose target is not inside a fold. The unfolding that is part of a change of the note (a child added to a folded node, a paste or a move into one) MUST belong to the step of that change. The folds a note is opened with, and showing tall code, a quote or a table in full, MUST NOT be steps.

#### Scenario: A press that changes nothing
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, and "Expand all" is pressed on the map, where nothing is folded
- **THEN** there is nothing to undo, and "Redo" still deletes the node

#### Scenario: A jump that unfolds nothing
- **WHEN** a node is deleted, `Ctrl+Z` is pressed, and a search jump goes to a node that is not inside a fold
- **THEN** "Redo" still deletes the node

#### Scenario: A child added to a folded node
- **WHEN** a child is added to the folded node "A", its text is typed, and `Ctrl+Z` is pressed once
- **THEN** the child is gone and "A" is folded

#### Scenario: Tall code shown in full
- **WHEN** right after a note is opened a tall code block is shown in full with `Space` and `Ctrl+Z` is pressed
- **THEN** nothing changes

### Requirement: Order of link target suggestions
When nothing has been typed after `[[`, the suggestions MUST come in this order, notes and other files together, each file once: the open note, the files in its folder, the files in the folders below it, the files opened recently (the last opened first), and the other files of the vault. Except for the recent ones, each group MUST be in alphabetical order of the names. For a note at the top of the vault the group of the folders below MUST be left out. When something has been typed, the better match MUST come first, for an equal match the group in the order above (the recent ones in their own order), and within a group the shorter name. Notes are compared by the name without the extension, other files by the name with it, and when a `/` is typed all files by the path. The list MUST hold at most 200 suggestions.

#### Scenario: Nothing typed
- **WHEN** `[[` is typed in `Maps/Plan.md`, whose folder also has `figure.png` and the folder `assets` with `demo.mp4`
- **THEN** the first suggestions are `Plan`, `figure` (`PNG`) and `demo` (`MP4`), and the files opened recently follow

#### Scenario: A vault with few other files
- **WHEN** `[[` is typed in a vault with many notes and one image in a folder of its own
- **THEN** the image has its place in the order like a note, and every file is listed once

#### Scenario: A note at the top of the vault
- **WHEN** `[[` is typed in a note at the top of the vault
- **THEN** after the files at the top of the vault come the files opened recently

#### Scenario: Narrow by the extension
- **WHEN** `[[png` is typed
- **THEN** the PNG files of the vault are among the suggestions

### Requirement: The suggestions can be read and do not hide the input
In the list the whole name, the folder and the label of the extension MUST be readable: a name or a folder too long for one line MUST wrap, and nothing MUST be cut. About five suggestions MUST be in sight at once where there is room, and the others MUST be reached by scrolling. The list MUST NOT cover the line being typed. When that height fits neither below nor above it, the list MUST take the side with more room, be as high as that room and scroll (with the wheel, a finger, and `↑` `↓`, which keep the chosen suggestion in sight). Scrolling the list MUST NOT move the map.

#### Scenario: Long names that differ only in the extension
- **WHEN** the vault has a `.png` and a `.pdf` with the same long name and that name is typed after `[[`
- **THEN** both suggestions show the name to its end, one with the label `PNG` and one with the label `PDF`

#### Scenario: Many files
- **WHEN** `[[` is typed in a vault with many files and a high pane
- **THEN** about five suggestions are in sight, and turning the wheel over the list shows the next ones while the map stays

#### Scenario: The same name in two folders
- **WHEN** two files with the same long name are in different folders and both are suggested
- **THEN** the folder of each is shown

#### Scenario: A phone with the on-screen keyboard
- **WHEN** `[[` is typed where neither the space above nor the space below holds five suggestions
- **THEN** the typed text stays visible, and the suggestions out of sight are reached by scrolling the list or with `↓`

### Requirement: What a chosen suggestion writes
A chosen suggestion MUST replace everything from `[[` to the typed position (and a `]]` right after it). For an image, a gif or a video (the extensions of `media`) an embed (`![[photo.png]]`) MUST be written, and for a note or any other file a link (`[[Plan]]`, `[[paper.pdf]]`), the same as for a file of the vault dropped on the map (`file-import`). The form (`[[name]]` or `[name](path)`) follows Obsidian's settings, and the text of a link MUST NOT be empty. When an embed is written and a `!` stands right before the `[[`, that `!` MUST be replaced too. When a link is written, a `!` typed before the `[[` MUST stay.

#### Scenario: Choose an image
- **WHEN** while editing `- Materials`, `[[dia` is typed, `diagram.png` is chosen and the edit is confirmed
- **THEN** the line becomes `- Materials![[diagram.png]]` and the node shows a thumbnail

#### Scenario: Choose an image after an exclamation mark
- **WHEN** `![[dia` is typed and `diagram.png` is chosen
- **THEN** `![[dia` is replaced by `![[diagram.png]]`, with one `!`

#### Scenario: Choose an image inside closed brackets
- **WHEN** `![[]]` is typed, the cursor is put between the brackets, `dia` is typed and `diagram.png` is chosen
- **THEN** the text becomes `![[diagram.png]]`, with one `!` and one `]]`

#### Scenario: Choose a PDF
- **WHEN** `[[pap` is typed and `paper.pdf` is chosen
- **THEN** `[[pap` is replaced by `[[paper.pdf]]`

#### Scenario: Choose a PDF with Markdown links
- **WHEN** Obsidian is set to Markdown links and `paper.pdf` is chosen
- **THEN** a link with a text that can be seen (`[paper.pdf](paper.pdf)`) is inserted

#### Scenario: Choose a note after an exclamation mark
- **WHEN** `![[Pl` is typed and the note `Plan` is chosen
- **THEN** the text becomes `![[Plan]]`

### Requirement: Matching characters of a suggestion are bold
When something has been typed after `[[`, the characters of a suggestion's name by which it was found MUST be bold, also when they are in separate places. The folder below the name MUST NOT be bold, also when a `/` is typed and the folder matches; the characters that match in the name are bold then too. The label of the extension MUST NOT change with what is typed. When nothing has been typed, nothing MUST be bold.

#### Scenario: Part of the name matches
- **WHEN** `[[search` is typed and `Related research.md` is suggested
- **THEN** `search` in its name is bold and the rest of the name is not

#### Scenario: Separate places
- **WHEN** `[[road 2` is typed and `Roadmap 2027.md` is suggested
- **THEN** `Road` and `2` are bold and `map` between them is not

#### Scenario: The folder matches too
- **WHEN** `[[plans/ro` is typed and `Plans/Roadmap.md` is suggested
- **THEN** `Ro` in the name is bold and the folder `Plans/` is not

#### Scenario: Only the extension matches
- **WHEN** `[[png` is typed and `photo.png` is suggested
- **THEN** its label `PNG` looks the same as when nothing is typed, and nothing in the name is bold

#### Scenario: Nothing typed
- **WHEN** only `[[` is typed
- **THEN** no character of the suggestions is bold

### Requirement: Key that fits the view
`F5` on the map MUST do the same as the "Fit to view" button (`Map-wide buttons and commands` in `obsidian-integration`), in the normal view and during a presentation. The selection MUST stay as it is, also when several nodes are selected. It MUST take priority over Obsidian's assignment for the same key. While a node is being edited, and while the focus is in the search bar, the map MUST NOT take the key.

#### Scenario: Fit with the key
- **WHEN** the map is zoomed in and `F5` is pressed
- **THEN** the whole map fits the screen, at the same zoom and position as with the "Fit to view" button

#### Scenario: Several nodes selected
- **WHEN** two nodes are selected and `F5` is pressed
- **THEN** the whole map fits the screen and both nodes are still selected

#### Scenario: While editing
- **WHEN** a node is being edited and `F5` is pressed
- **THEN** the view does not change and editing goes on

#### Scenario: In the search bar
- **WHEN** the focus is in the search bar and `F5` is pressed
- **THEN** the view does not change

### Requirement: Starting code, a quote, a table or a comment by typing its marker
When, in the one-line input of a node without children (not the root), the line newly comes to start with the marker of a block, the input MUST become the multi-line input of `Editing code, quotes and tables` at once, and the kind MUST be decided by the marker:

| Marker at the start of the line | Kind | The input then holds |
| --- | --- | --- |
| ` ``` ` or `~~~` | Code | the fence, and the closing fence on the next line; the cursor after the opening fence |
| `>` | Quote | what was typed |
| `\|` | Table | what was typed |
| `<!--` or `%%` | Comment | the start and the end mark on one line; the cursor between them |

In the input of a bullet or numbered item, the first three rows MUST apply right after the marker of the item too (`- `, `3. `, `- [ ] `); the marker of the item is then dropped and the item becomes the block. In a heading they apply only when the `#` were deleted first. During an IME composition the input MUST NOT change; it is looked at when the composition ends.

A text that already started with the marker when editing began MUST stay in the one-line input. There, `Alt+Enter` and `Shift+Enter` MUST open the multi-line input with a line break at the cursor.

When the marker is deleted again and only one line is left, the one-line input MUST return, with the marker of the item if there was one. `Esc` MUST restore the node, and leave a new node as if it was never created. Leaving the edit by clicking elsewhere with nothing but the marker typed MUST do the same.

#### Scenario: Write a table
- **WHEN** a sibling is added after a text node, `| a | b |` is typed, `Alt+Enter` is pressed, `| 1 | 2 |` is typed and `Enter` is pressed
- **THEN** the node is a table with the header "a", "b" and one row

#### Scenario: Write a quote of two lines
- **WHEN** a sibling is added after a text node, `> one` is typed, `Alt+Enter` is pressed, `> two` is typed and `Enter` is pressed
- **THEN** the node is one quote of two lines

#### Scenario: Write code in the middle of a note
- **WHEN** a sibling is added after a text node that has other nodes after it, and ` ``` ` is typed
- **THEN** the input holds the opening and the closing fence with the cursor after the opening one. After `js`, `Alt+Enter`, `run()` and `Enter`, the node is code of three lines and every other node is as before

#### Scenario: Below an item
- **WHEN** a child is added to the bullet "Steps" (the input shows `- `) and `>` is typed
- **THEN** the input is a multi-line input that holds `>`. When `> note` is committed, the quote is a child of "Steps"

#### Scenario: Take the marker back
- **WHEN** in the input `- `, `|` is typed and then deleted with `Backspace`
- **THEN** the one-line input shows `- ` again

#### Scenario: A table row that was in the note
- **WHEN** the text node `| a | b |` is edited with `F2`, a letter is added and `Enter` is pressed
- **THEN** it is still a text node

#### Scenario: A new line in a table row that was in the note
- **WHEN** the text node `| a | b |` is edited with `F2`, and `Alt+Enter`, `| 1 | 2 |` and `Enter` follow
- **THEN** the node is a table

#### Scenario: A node with children
- **WHEN** a bullet that has children is edited, and `>` is typed at the start of its text
- **THEN** the input stays the one-line input
