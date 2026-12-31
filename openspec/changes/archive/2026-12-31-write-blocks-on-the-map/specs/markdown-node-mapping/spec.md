# markdown-node-mapping

## ADDED Requirements

### Requirement: A block does not take in the nodes after it
When the note is written after a command, a code fence or a comment that is not closed inside its own node MUST NOT take in the lines of the nodes after it. Mind Sweeper MUST close it at the end of its own node, whatever the command was (committing an input, pasting, moving, adding a node after it).

- A code fence MUST be closed with the same characters on a line of its own. This MUST be done also when nothing follows, if the node was changed. Code that is not closed at the very end of the note MUST stay as it is while it is not changed and nothing is written after it
- A comment MUST be closed with its end mark (`-->` or `%%`) only when an end mark further down in the note would close it. Without one, it is not a comment (`What is not read as a comment`) and MUST stay as it is

Code, a quote, a table or a comment written into a node that had another kind MUST be separated from the text before and after it by blank lines, so that Markdown does not read the next line as its continuation. When code, a quote, a table or a comment is rewritten to one heading line, the nodes after it MUST keep their parent.

#### Scenario: Only a fence
- **WHEN** a text node in the middle of a note is rewritten to ` ``` ` and committed
- **THEN** the node becomes empty code, the file holds the opening and the closing fence, and all other nodes are as before

#### Scenario: The closing fence was deleted
- **WHEN** code in the middle of a note is edited, its closing fence is deleted and it is committed
- **THEN** the closing fence is written again, and the nodes after it are as before

#### Scenario: A comment left open above another comment
- **WHEN** the text `<!-- later` is committed in a note that has `<!-- memo -->` further down
- **THEN** the node becomes the comment `<!-- later -->`, and the nodes between the two comments are as before

#### Scenario: Paste code that is not closed
- **WHEN** a fence and one line, without a closing fence, are copied in another app and pasted on a bullet in the middle of a note
- **THEN** closed code becomes a child of the bullet, and the nodes after it are as before

#### Scenario: Add a node after code that is not closed
- **WHEN** a note ends with code without a closing fence, and a sibling is added after that code
- **THEN** the code gets a closing fence and the new node is a node of its own

#### Scenario: Not touched
- **WHEN** a note ends with code without a closing fence, and another node is edited
- **THEN** the lines of the code do not change

#### Scenario: A quote above text
- **WHEN** the first of two text nodes on lines that follow each other is rewritten to `> a`
- **THEN** a blank line is written between the quote and the second text

### Requirement: A table without its delimiter row
When the text of the multi-line input is committed and its first line starts and ends with `|`, but the second line is not a delimiter row (`| --- | --- |`), Mind Sweeper MUST add a delimiter row below the first line, with as many columns as the first line has. A first line that itself is a delimiter row, and a text that only starts with `|`, MUST be left as typed. A single line committed in the one-line input MUST NOT get one.

#### Scenario: Only the header
- **WHEN** `| | |` is typed into a new node and committed
- **THEN** the node is a table of two empty columns, written as `| | |` and `| --- | --- |`

#### Scenario: Header and rows
- **WHEN** `| a | b |` and, on the next line, `| 1 | 2 |` are committed
- **THEN** `| --- | --- |` is written between them

#### Scenario: Not a row
- **WHEN** `|x| < 3` is typed into a new node and committed
- **THEN** the node is the text `|x| < 3`

### Requirement: Code on the line of an item
When a code fence follows right after the marker of a bullet or numbered item, or after its checkbox (`` - ```js ``), Mind Sweeper MUST read the item as a node without text, with the code as its first child. The code MUST end at its closing fence. When there is no closing fence before the next item or heading that is not inside the item, the code MUST end with the item, so that the nodes after it are read as usual. Other code inside an item that is not closed anywhere below MUST also end with that item, not at the end of the note.

The lines MUST be written back as they are while neither node is changed or moved. An item without text and without a checkbox whose first child is code MUST be written with the opening fence on the line of the item, unless the note has the code on a line of its own there. When the item gets a text, the code MUST be written on lines of its own below it.

#### Scenario: Read code on the line of an item
- **WHEN** a note has `` - ```js ``, an indented line `a`, an indented closing fence and then `- b`
- **THEN** the map shows an empty bullet with the code as its child, and the bullet "b" as its sibling, and the file does not change

#### Scenario: Not closed
- **WHEN** a note has `` - ``` is a fence `` followed by `- b`, and closed code further down
- **THEN** "b" is a bullet and the code further down is a node of its own

#### Scenario: Lines without the indentation
- **WHEN** the lines of the code and its closing fence are not indented, and no item or heading stands between them
- **THEN** they belong to the code

#### Scenario: Write a text into the item
- **WHEN** the text "Example" is committed in the empty item of `` - ```js ``
- **THEN** the file has `- Example`, and the code on lines of its own below it, still as its child

#### Scenario: A fence as the text of an item with children
- **WHEN** ` ```js ` is committed as the text of a bullet that has a child
- **THEN** the bullet has no text, closed empty code is its first child, and the child it had follows
