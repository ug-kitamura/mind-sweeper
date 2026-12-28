## ADDED Requirements

### Requirement: The copy of a video is made even when its first frame is late
The reduced copy of a video thumbnail is made from the first frame the video shows. When that frame cannot be read yet at the moment the video has loaded, it MUST be asked for again shortly, a few times, and the copy MUST be kept once the frame can be read. After the last try nothing is kept, and the thumbnail is loaded the usual way the next time it is drawn.

#### Scenario: The first frame of a video is not readable at once
- **WHEN** a video thumbnail has loaded but its first frame cannot be read at that moment
- **THEN** the frame is asked for again a moment later, the copy is kept, and the next time the thumbnail is drawn it is drawn from the copy
