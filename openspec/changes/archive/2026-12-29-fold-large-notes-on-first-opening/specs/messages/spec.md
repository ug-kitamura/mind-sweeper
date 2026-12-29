## MODIFIED Requirements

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

