## ADDED Requirements

### Requirement: Paths with parentheses or a part, and escaped embeds
The path of a Markdown image (`![text](path)`) MUST be read to its end also when it holds a pair of parentheses. What follows `#` in it MUST NOT be part of the path, as in `![[path#…]]`. An embed whose `!` is escaped with a backslash (`\![[diagram.png]]`) MUST NOT be read as an embed.

#### Scenario: Parentheses in the name
- **WHEN** there is a node `![](photo%20(1).png)` and `photo (1).png` is in the vault
- **THEN** its thumbnail appears

#### Scenario: A part of a video
- **WHEN** there is a node `![](clip.mp4#t=3)` and `clip.mp4` is in the vault
- **THEN** its thumbnail appears

#### Scenario: Escaped
- **WHEN** there is a node `\![[diagram.png]]`
- **THEN** no thumbnail appears
