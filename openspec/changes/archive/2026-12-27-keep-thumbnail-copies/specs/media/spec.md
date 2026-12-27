## ADDED Requirements

### Requirement: Thumbnails shown again
Once a thumbnail of a vault file has been shown, a reduced copy of it MUST be kept in memory while the map is open. When the same thumbnail is drawn again (unfolding, "Expand all", after editing the node), it MUST be drawn from that copy in the same frame as its node, at its final size. Copies MUST NOT be written to disk, at most 200 MUST be kept (the least recently used go first), and a file that changed MUST get a new copy.

#### Scenario: Unfold a branch whose pictures were shown before
- **WHEN** a branch with image thumbnails is folded and unfolded again
- **THEN** the thumbnails are there in the first frame that shows the nodes, at the same size as before, and the nodes do not change size afterwards

#### Scenario: Videos and gifs
- **WHEN** a branch with a video thumbnail and a gif thumbnail is folded and unfolded again
- **THEN** both thumbnails are there in the first frame, each with a ▶ over it

#### Scenario: A thumbnail drawn from a copy opens the modal
- **WHEN** a thumbnail that was drawn from a copy is clicked
- **THEN** the modal opens and shows the original image, not the reduced copy

#### Scenario: Export
- **WHEN** the map is exported while an image thumbnail is drawn from a copy
- **THEN** the thumbnail is in the exported picture

#### Scenario: The first time
- **WHEN** a thumbnail is shown for the first time since the map was opened
- **THEN** it appears as before, once the image has loaded

#### Scenario: Outside addresses
- **WHEN** a node embeds an image at an outside address (`https://…`)
- **THEN** no copy is kept and the image is loaded from that address each time, as before
