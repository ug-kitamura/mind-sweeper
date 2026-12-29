# messages Specification

## Purpose

Defines how the plugin shows short notices (messages) to the user. Notices appear in one place at the bottom right of the map, not as Obsidian notices. The situations are limited, the same text is not stacked, and they are kept from getting in the way.

## Requirements

### Requirement: Notices appear at the bottom right of the map
Short notices (messages) from the plugin to the user MUST appear at the bottom right inside the pane of that map, not as Obsidian notices. The plugin MUST NOT use Obsidian notices. To avoid overlapping Obsidian's status bar, they MUST appear about 44px above the bottom edge of the pane. A message MUST start to disappear after about 5 seconds (a message that reports progress stays until the work ends). A click MUST also dismiss it. When several are shown, they MUST be stacked vertically. They MUST NOT appear in exported pictures. Operations over a message MUST NOT act on the map. During a presentation they MUST appear in the same place.

#### Scenario: Shown at the bottom right
- **WHEN** a branch is exported as PNG
- **THEN** "Exported: " and the saved place appear at the bottom right of the map pane. No Obsidian notice appears

#### Scenario: Disappears
- **WHEN** about 5 seconds pass after a message appeared
- **THEN** the message disappears

#### Scenario: Dismiss by click
- **WHEN** a message is clicked
- **THEN** the message disappears and the selection of the map does not change

#### Scenario: Not in the picture
- **WHEN** an export is done while a message is shown
- **THEN** the message is not in the resulting picture

#### Scenario: Does not overlap the status bar
- **WHEN** a message appears in a map in the pane at the bottom right of the window
- **THEN** the message appears above the status bar (backlinks, word count and so on) and does not overlap it

### Requirement: The setting "Animation" decides whether messages fade
Whether the messages at the bottom right fade MUST be decided by the plugin setting "Animation". When on, they MUST fade in and fade out. When off, they MUST appear and disappear without fading. The operating system's "reduce motion" setting ("Animation effects" on Windows) MUST NOT be consulted. If the setting changes while a message is shown, its disappearance MUST follow the setting at that time. The display time, the position and dismissal by click MUST be the same either way. The description of the setting "Animation" MUST mention the fading of messages.

#### Scenario: Setting on
- **WHEN** the setting "Animation" is on and a message appears and disappears
- **THEN** the message goes gradually from transparent to opaque, and gradually fades before it is gone

#### Scenario: Setting off
- **WHEN** the setting "Animation" is off and a message appears and disappears
- **THEN** the message appears at once and disappears at once, without intermediate opacity

#### Scenario: The OS setting is not consulted
- **WHEN** on a computer where the operating system's "reduce motion" setting is enabled, the setting "Animation" is on and a message appears and disappears
- **THEN** the message fades in and fades out

### Requirement: Messages with the same text are not stacked
When a message with the same text is shown again while a timed message is shown, no new box MUST be added, and the time until the shown box disappears MUST restart. Messages with different text MUST be stacked vertically as separate boxes.

#### Scenario: Repeating a move that cannot be placed
- **WHEN** a table node is selected and `Ctrl+arrow` is pressed three times in a row in a direction where it cannot be placed
- **THEN** only one box "Code, quote and table nodes cannot be placed after a heading." is shown, and it disappears about 5 seconds after the last press

### Requirement: Situations that show a message
Messages at the bottom right MUST be shown only in the following situations.

- Progress and result of an export (`Export messages` in `export`)
- An outside file was copied into the vault, copying is taking time, or a file could not be imported (`Report copies` in `file-import`)
- A code, quote or table node could not be placed by a move with keys or by committing an edit
- The clipboard could not be used by copy, cut or paste from the menu
- The name could not be changed when editing the root (the file name): invalid characters, or a file with the same name
- A large note was opened folded to the second level (`First opening of a large note` in `obsidian-integration`)

For operations whose result is visible on the screen, no message MUST be shown: saving, successful copy, cut and paste, undo and redo, folding, search, entering and leaving presentation mode, vault files added without copying. In situations decided to stay silent (drops and pastes that cannot be placed, adding to a node that cannot have children, operations blocked during a presentation), no message MUST be shown either.

#### Scenario: A move that cannot be placed
- **WHEN** a table node is selected and `Ctrl+arrow` is pressed in a direction that would put it after a heading
- **THEN** the tree does not change and "Code, quote and table nodes cannot be placed after a heading." appears at the bottom right. No Obsidian notice appears

#### Scenario: The name cannot be changed
- **WHEN** the root is edited with `F2` and `a/b` is typed and committed
- **THEN** the file name does not change and "The name contains characters that cannot be used in a file name." appears at the bottom right

#### Scenario: The clipboard cannot be used
- **WHEN** "Paste" is chosen from the menu in an environment where the clipboard cannot be read
- **THEN** "Could not use the clipboard." appears at the bottom right

#### Scenario: Nothing on success
- **WHEN** a node is copied with `Ctrl+C` and pasted on another node with `Ctrl+V`
- **THEN** no message appears

#### Scenario: A large note opened folded
- **WHEN** a note of more than 1000 nodes with no folding saved is opened as a map
- **THEN** "This note is large, so it was opened folded to the second level." appears at the bottom right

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

### Requirement: Notice of nodes that ended up somewhere other than where they were placed
When a rule placed after a heading went inside the heading just before it (`A rule placed after a heading goes inside the preceding heading` in `markdown-node-mapping`), the notice "Placed the rule inside the heading before it." MUST appear at the bottom right. A rule that ended up exactly where it was placed MUST NOT be reported.

Besides that, if any node ended up under a parent other than where the command placed it, their number MUST be reported at the bottom right (under the rule `Nodes that were not operated on do not move` in `markdown-node-mapping` this does not happen; the notice exists so that, if it does, nodes are not moved silently).

#### Scenario: Place a rule between headings
- **WHEN** a rule is moved between the headings "A" and "B"
- **THEN** the rule appears at the bottom of the children of "A", and "Placed the rule inside the heading before it." appears at the bottom right

#### Scenario: Place a rule inside a heading
- **WHEN** a rule is moved to the bottom of the children of the heading "A"
- **THEN** the rule appears where it was placed. No notice appears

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
