## ADDED Requirements

### Requirement: Writing never creates or changes front matter
Writing the tree back to the file MUST NOT create front matter in a note that has none, and MUST NOT change the front matter of a note that has it. Reading back what was written MUST give the same front matter, and no node of the tree may be read as part of it. The rule that decides what is front matter MUST be the same one for reading and for writing.

#### Scenario: Undo gives the note back
- **WHEN** in a note without front matter that holds the text "a", a rule, the text "b" and a rule, "a" is deleted and then "Undo" is run
- **THEN** the file is exactly as before the deletion, starting with "a", with no line twice

#### Scenario: A note with front matter
- **WHEN** a note has front matter, and a rule is moved to be the first node
- **THEN** the front matter is unchanged, a blank line separates it from the rule as for any first node, and no further blank line is added

### Requirement: A blank line before a rule that would open front matter
When the note has no front matter and the written file would start with a `---` line that would be read as the start of front matter (another `---` line follows somewhere), one blank line MUST be written before it. The rule MUST keep its markers. Writing MUST NOT add a blank line for this in any other case. Once in the file it is an ordinary blank line before the first node: it is kept while that node stays first, and it MUST go away when the rule is no longer the first node.

#### Scenario: Delete the node before a rule at the top
- **WHEN** a note without front matter holds the text "a", a rule, the text "b" and a rule, in that order, and "a" is deleted
- **THEN** the file starts with a blank line and then `---`; the map shows the rule, "b" and the rule, and the note has no properties

#### Scenario: Move a rule to the top
- **WHEN** in a note whose headings "A" and "B" each end with a rule, the rule of "A" is dropped right before "A"
- **THEN** the rule is the first node of the map, the file starts with a blank line, and "A", "B" and their children are all still on the map

#### Scenario: The blank line goes away
- **WHEN** the rule at the top is then moved back below the first node
- **THEN** the file no longer starts with a blank line

#### Scenario: A single rule at the top
- **WHEN** a note is the two nodes `---` and the text "b" (no other `---` line), and "b" is edited
- **THEN** the file still starts with `---`, with no blank line before it

### Requirement: Pasted text is not read as front matter
Pasted text MUST be read without front matter: a `---` line at its start MUST be read as a rule, whatever follows.

#### Scenario: Paste text that starts and ends with a rule
- **WHEN** the clipboard has `---`, a blank line, `x`, a blank line and `---` from another app, and a bullet is selected and pasted on
- **THEN** a rule, "x" and a rule are added under the bullet
