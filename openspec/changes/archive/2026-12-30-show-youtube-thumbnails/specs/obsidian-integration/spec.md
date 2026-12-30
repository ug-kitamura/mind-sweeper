## MODIFIED Requirements

### Requirement: Showing an embed as a link is for display only
Showing an embed as a link MUST NOT change the file, and the input while editing MUST show the text as written. Embeds inside inline code, code blocks and comments, and those whose `!` is escaped (`\![[Note]]`), MUST stay as they are. An embed of an outside address (`![](https://…)`) that `media` does not show as a thumbnail, and an image or video embed whose file is not found MUST be shown as before.

#### Scenario: The file and the input
- **WHEN** a note with the node `- See ![[Plan memo]]` is opened as a map and `F2` is pressed on that node
- **THEN** the input shows `- See ![[Plan memo]]`, and after `Esc` the file has not changed

#### Scenario: Inside code
- **WHEN** the node `` Write `![[Plan memo]]` `` is shown
- **THEN** it shows `![[Plan memo]]` as code, not a link

#### Scenario: An image at an outside address
- **WHEN** the node `![](https://example.com/badge)` is shown
- **THEN** it is shown as before, not as a link
