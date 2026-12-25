## MODIFIED Requirements

### Requirement: Notice of changes made to fit the place
After any of moving, reordering, deleting, pasting or committing an input, when the kind of a node changed automatically to fit where it was placed, a notice MUST appear at the bottom right. When there is one way of changing, it MUST name the original kind and the new kind, and for two or more nodes also the count. When there are several ways of changing, it MUST give only the number of nodes that changed.

#### Scenario: Drop a heading onto an item
- **WHEN** a heading node is dropped on the right half of a bullet
- **THEN** the heading becomes a bullet and "Changed a heading to a bullet to fit where it was placed." appears at the bottom right

#### Scenario: Several change together
- **WHEN** two text nodes are selected and moved to be children of a bullet
- **THEN** "Changed 2 text nodes to bullet to fit where they were placed." appears at the bottom right

#### Scenario: The kind does not change
- **WHEN** a bullet is moved to be a child of another bullet
- **THEN** no notice appears

#### Scenario: Undo
- **WHEN** `Ctrl+Z` is pressed after a move that changed a kind
- **THEN** the kind returns and no notice appears

#### Scenario: Rewriting it yourself
- **WHEN** in the input of a bullet, the marker is rewritten to `1.` and committed
- **THEN** it becomes a numbered item and no notice appears

## ADDED Requirements

### Requirement: Kind changes of pasted nodes
Nodes pasted from what was copied or cut in a map MUST be compared with the kind they had when they were copied or cut, and a change MUST be reported with the same notice as for moved nodes. Nodes pasted from text copied in another app MUST NOT be reported.

#### Scenario: Cut a heading and paste it on an item
- **WHEN** a heading node is cut with `Ctrl+X` and pasted on a bullet with `Ctrl+V`
- **THEN** the heading becomes a bullet and "Changed a heading to a bullet to fit where it was placed." appears at the bottom right

#### Scenario: Copy a heading and paste it on an item
- **WHEN** a heading node is copied with `Ctrl+C` and pasted on a bullet with `Ctrl+V`
- **THEN** the pasted copy becomes a bullet and the same notice appears

#### Scenario: A paste that keeps the kind
- **WHEN** a bullet is cut and pasted on another bullet
- **THEN** no notice appears

#### Scenario: Text from another app
- **WHEN** a line of plain text copied in another app is pasted on a bullet and becomes a bullet
- **THEN** no notice appears

### Requirement: Kind changes that are not reported
Nodes the user changed by rewriting the line, newly added nodes, and undo and redo MUST NOT be reported as kind changes. A change of heading level alone MUST NOT be reported.

#### Scenario: Adding a node
- **WHEN** a child is added to a bullet with `Tab`
- **THEN** no notice appears

#### Scenario: Only the heading level changes
- **WHEN** a level 2 heading is moved to be a child of another level 2 heading and becomes level 3
- **THEN** no notice appears
