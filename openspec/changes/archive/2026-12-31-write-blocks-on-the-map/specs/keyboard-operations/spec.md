# keyboard-operations

## ADDED Requirements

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
