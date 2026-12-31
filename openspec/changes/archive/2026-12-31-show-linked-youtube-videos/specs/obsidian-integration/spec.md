## MODIFIED Requirements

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
- **THEN** the text is the link "Plan memo" and the thumbnail of the image is below it

#### Scenario: Right after an exclamation mark
- **WHEN** the node `Read this!![[Plan memo]]` is shown
- **THEN** it reads "Read this!Plan memo", "Plan memo" is a link, and nothing of the content of that note appears
