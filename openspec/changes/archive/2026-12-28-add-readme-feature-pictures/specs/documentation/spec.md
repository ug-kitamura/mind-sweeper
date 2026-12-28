## ADDED Requirements

### Requirement: The README shows blocks and media with pictures
"Code, quotes and tables" in `README.md` and `README.ja.md` MUST show three pictures: a tall table that is cut partway with the mark at the bottom, a code block shown whole, and a quote shown whole. "Images and videos" MUST show one short animation without sound, at most 10 seconds long, in which a video in the vault is dropped onto a node, the node with a thumbnail appears, a click enlarges it, `Ctrl+wheel` changes its size and a click plays it; the pointer and the clicks MUST be visible in it. The pictures MUST be files in `assets/` (the animation as a GIF), MAY differ per language, and MUST hold only sample content made for the purpose. A change that alters how these nodes or the enlarged view look MUST retake them.

#### Scenario: Someone cannot picture a folded table
- **WHEN** someone reads "Code, quotes and tables"
- **THEN** a picture shows a table inside one node, cut partway, with the mark that shows the whole

#### Scenario: Someone wonders how a video gets onto the map
- **WHEN** someone reads "Images and videos"
- **THEN** an animation shows the drop, the thumbnail, the enlarged view, the change of size and the playback, with the pointer and the clicks marked
