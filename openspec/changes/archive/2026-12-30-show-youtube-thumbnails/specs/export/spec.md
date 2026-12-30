## ADDED Requirements

### Requirement: A picture that cannot be read is left out alone
When the picture of a thumbnail can be shown but not read for an export (an outside address whose server does not allow it), only that picture MUST be left out. The frame of its thumbnail, with the ▶ of a video, and every other thumbnail MUST be in the exported picture.

#### Scenario: A YouTube video beside an image of the vault
- **WHEN** a map with a YouTube embed and `![[diagram.png]]` is exported, and the picture of the YouTube video cannot be read
- **THEN** the export is made, with `diagram.png` and with an empty frame and a ▶ for the video
