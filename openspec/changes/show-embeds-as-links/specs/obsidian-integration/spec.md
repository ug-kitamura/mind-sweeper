## ADDED Requirements

### Requirement: Embeds other than images and videos are shown as links
An embed whose target is not an image, a gif or a video as defined in `media` (a note, a heading or a block of a note, a PDF, audio, a canvas and any other file) MUST be shown as a link to its target, and its content MUST NOT be drawn in the node. This MUST hold for `![[target]]` and `![text](path)`, in heading, bullet, numbered and text nodes and inside tables and quotes. The link MUST look and behave as an ordinary link, with no mark that tells it is an embed.

#### Scenario: Embed of a note
- **WHEN** the node `- See ![[Plan memo]] first` is shown
- **THEN** the text of the node is "See Plan memo first", "Plan memo" is a link, and nothing of the content of that note appears in the node

#### Scenario: Open the link
- **WHEN** the link shown for `![[Plan memo]]` is clicked
- **THEN** the note "Plan memo" opens, as for `[[Plan memo]]`

#### Scenario: A part of a note
- **WHEN** the nodes `![[Plan memo#Cost]]`, `![[Plan memo#^a1]]` and `![[#Cost]]` (a heading of the same note) are shown
- **THEN** each is a link that reads as `[[Plan memo#Cost]]`, `[[Plan memo#^a1]]` and `[[#Cost]]` do

#### Scenario: Brackets in the heading or the text
- **WHEN** the nodes `![[Plan memo#[WIP] Cost]]` and `![[Plan memo|[draft] plan]]` are shown
- **THEN** each is a link, and nothing of the content of that note appears

#### Scenario: Other files
- **WHEN** the nodes `![[paper.pdf]]` and `![[talk.mp3]]` are shown
- **THEN** each is a link, with no viewer and no player

#### Scenario: Inside a table and a quote
- **WHEN** a cell of a table holds `![[Plan memo\|plan]]` and a quote holds `![[Plan memo]]`
- **THEN** the cell shows the link "plan" and the quote shows the link "Plan memo"

#### Scenario: After inline code at the start of a line in a quote
- **WHEN** a quote has a line that starts with the inline code `` ```x``` `` and the next line holds `![[Plan memo]]`
- **THEN** the second line shows the link "Plan memo"

#### Scenario: Beside an image
- **WHEN** the node `- ![[Plan memo]] ![[diagram.png]]` is shown and `diagram.png` is in the vault
- **THEN** the text is the link "Plan memo" and the thumbnail of the image follows it

#### Scenario: Right after an exclamation mark
- **WHEN** the node `Read this!![[Plan memo]]` is shown
- **THEN** it reads "Read this!Plan memo", "Plan memo" is a link, and nothing of the content of that note appears

### Requirement: The text of a link shown for an embed
The link shown for an embed MUST read as the ordinary link to the same target with the same text does. A size written for the embed (`|800`, `|600x400`) MUST NOT be shown as the text of the link. When an embed in the form `![text](path)` has no text, or only a size, the link MUST read as the file name without `.md`.

#### Scenario: With a text
- **WHEN** the node `![[Plan memo|the plan]]` is shown
- **THEN** the link reads "the plan"

#### Scenario: With a size
- **WHEN** the node `![[Drawing.excalidraw|800]]` is shown
- **THEN** the link reads "Drawing.excalidraw", not "800"

#### Scenario: Markdown form
- **WHEN** the nodes `![the plan](notes/Plan%20memo.md)` and `![](notes/Plan%20memo.md)` are shown
- **THEN** the links read "the plan" and "Plan memo"

### Requirement: Showing an embed as a link is for display only
Showing an embed as a link MUST NOT change the file, and the input while editing MUST show the text as written. Embeds inside inline code, code blocks and comments, and those whose `!` is escaped (`\![[Note]]`), MUST stay as they are. An embed of an outside address (`![](https://…)`) and an image or video embed whose file is not found MUST be shown as before.

#### Scenario: The file and the input
- **WHEN** a note with the node `- See ![[Plan memo]]` is opened as a map and `F2` is pressed on that node
- **THEN** the input shows `- See ![[Plan memo]]`, and after `Esc` the file has not changed

#### Scenario: Inside code
- **WHEN** the node `` Write `![[Plan memo]]` `` is shown
- **THEN** it shows `![[Plan memo]]` as code, not a link

#### Scenario: An image at an outside address
- **WHEN** the node `![](https://example.com/badge)` is shown
- **THEN** it is shown as before, not as a link
