# file-import

## MODIFIED Requirements

### Requirement: Where file nodes are added
The node added for a file brought in MUST go, for a drop, at the end of the children of the node when dropped on its right half, and just above the node at the same level when dropped on its left half (the same as a dragged node, `pointer-operations`). On the root both halves MUST mean the end of its children. When dropped where there is no node, and for a paste, it MUST go at the end of the children of the selected node. Several files MUST keep their order in either place. At the end of children the kind rules are the same as for pasting text (paste in `keyboard-operations`). Just above a node, the added node MUST have the kind of that node, like a sibling added with a key (a bullet above a bullet, a numbered item above a numbered item, a heading above a heading, text above text; above code, a quote, a table or a rule, what a new node gets there). The selection after it is the same as after a paste: the node dropped on. On the right half of a code, quote, table or rule node, and for a paste on one, nothing MUST happen (the file is not copied either). Where a scenario says only that a file is dropped on a node, the right half is meant. While a file is dragged over the map, the color of the target node MUST change (for outside files and for files dragged from inside Obsidian). When the clipboard has both files and text, the files MUST be used. During a presentation, no drop or paste of any file MUST do anything.

#### Scenario: Drop on the left half
- **WHEN** `Plan memo.md` is dropped from Obsidian's file list on the left half of the node `- Materials`, a child of `- Project`
- **THEN** a node `[[Plan memo]]` is added just above `Materials`, as a child of `Project`

#### Scenario: Drop several on the left half
- **WHEN** `diagram.png` and `document.pdf` are dropped together on the left half of `- Materials`
- **THEN** the nodes `![[diagram.png]]` and `[[document.pdf]]` are added just above `Materials` in this order, and one `Ctrl+Z` removes both

#### Scenario: The kind of a node added above
- **WHEN** `target.md` is dropped on the left half of `- second` in the top-level list `- first`, `- second`, `- third`
- **THEN** the list is `- first`, `- [[target]]`, `- second`, `- third`, with no blank line between them

#### Scenario: Drop on the root
- **WHEN** a file is dropped on the left half of the root
- **THEN** a node is added at the end of the children of the root

#### Scenario: Drop where there is no node
- **WHEN** `- Others` is selected and then a file is dropped where there is no node
- **THEN** a node is added at the end of the children of `Others`

#### Scenario: A target that cannot take it
- **WHEN** a file is dropped on the right half of a table node
- **THEN** nothing happens and the file is not copied

#### Scenario: While dragging
- **WHEN** a file is dragged from Obsidian's file list over the node `- Materials`
- **THEN** the color of the node `Materials` changes

## REMOVED Requirements

### Requirement: No drag and drop on mobile
**Reason**: Files of the vault can now be dropped on the map on a phone and a tablet.
**Migration**: Replaced by "Drag and drop on mobile".

## ADDED Requirements

### Requirement: Drag and drop on mobile
On Obsidian's mobile app, files of the vault dragged inside Obsidian (from the file list, or a link) MUST be droppable on the map with the same result as on desktop. Files from outside Obsidian that are dropped on the map MUST NOT be imported there, and nothing inside the map MUST start the system's drag and drop (a long press that lifts a link, a picture or selected text). On desktop, both MUST work.

#### Scenario: A note from the file list on a phone
- **WHEN** on a phone `Plan memo.md` is dragged from Obsidian's file list and dropped on the node `- Materials`
- **THEN** a node `[[Plan memo]]` is added at the end of the children of `Materials` and no file is created

#### Scenario: An outside file dropped on a phone
- **WHEN** on a phone a file from outside Obsidian is dropped on a node
- **THEN** no file is created in the vault and the note is unchanged

#### Scenario: Something in the map is lifted on a phone
- **WHEN** on a phone the system starts a drag from a link inside a node
- **THEN** the drag is cancelled

#### Scenario: Desktop
- **WHEN** on desktop a file is dropped on a node
- **THEN** it is imported and a node for it is added
