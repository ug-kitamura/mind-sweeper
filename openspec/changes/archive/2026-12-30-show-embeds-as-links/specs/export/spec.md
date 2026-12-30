## ADDED Requirements

### Requirement: Embeds in the name of an exported branch
In the name of an exported branch, an embed of an image, a gif or a video in the node text MUST be left out, and any other embed MUST be written as the text of the link that the map shows for it, without the `!`.

#### Scenario: A node that embeds a note
- **WHEN** in the note `Review memo` the branch `See ![[Plan memo]] first` is exported as PNG
- **THEN** the name is `Review memo - See Plan memo first.png`
