## MODIFIED Requirements

### Requirement: How the leading icon is shown
The leading icon (`Leading icon` in `markdown-node-mapping`) MUST be shown on the map before the text as a line drawing of the same shape as in the panel, not as an emoji character. The line drawing MUST be in a single accent color, and the colors of the emoji MUST NOT be used. Its size MUST match the height of the text. On a node with a bullet circle, a number or a checkbox, it MUST come after them and before the text. While editing, the line drawing MUST be hidden and the input MUST show the emoji character. Emoji that are not at the head of the line, and emoji other than the fixed ones of `Leading icon`, MUST be shown as characters.

#### Scenario: A bullet with an icon
- **WHEN** the node `- 💡 Idea` is shown
- **THEN** the bullet circle, the line drawing of a light bulb and "Idea" are lined up in that order, and no 💡 appears in the text

#### Scenario: Start editing
- **WHEN** the node `- 💡 Idea` is selected and `F2` is pressed
- **THEN** the input shows `- 💡 Idea` and the line drawing is hidden

#### Scenario: An emoji in the middle
- **WHEN** the node `- Idea 💡` is shown
- **THEN** no line drawing appears and the text stays `Idea 💡`

#### Scenario: An emoji outside the list
- **WHEN** the node `- 🚀 Launch` is shown
- **THEN** no line drawing appears and the text stays `🚀 Launch`
