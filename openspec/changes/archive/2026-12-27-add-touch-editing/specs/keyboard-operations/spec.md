## MODIFIED Requirements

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
