## Why

The author made a video of about 50 seconds that goes through the main features (a long note opened as a map, zoom, tables, code and quotes as nodes, editing, adding children, dropping an image and a video, the enlarged view and playback, moving a node, icons and formatting, the Markdown that results) and added it to both READMEs as a section "Demo" before "Installation" (2026-12-30). The spec `documentation` fixes the order of the README and does not know this section. The short animation under "Images and videos" shows the same steps as one part of the new video, so it is no longer needed (the author agreed to remove it, 2026-12-30).

## What Changes

- The spec gains the "Demo" section: its place in the order of the README and what it holds.
- The animation under "Images and videos" (`assets/media.gif`, `assets/media.ja.gif`) is removed from both READMEs and from `assets/`. The picture of block nodes stays.
- `docs/design-notes.md`: the note on the README pictures no longer describes the animation, and says how the demo video is kept and where it plays.

## Impact

- Spec `documentation`: "Order of the README" is modified, "The README shows blocks and media with pictures" is removed and its part about the picture of block nodes continues as the new "The README shows blocks with a picture" (a modified requirement cannot drop a scenario), "The README has a demo video" is added.
- Files: `README.md`, `README.ja.md`, `assets/media.gif`, `assets/media.ja.gif` (deleted), `docs/design-notes.md`.
- No code, styles or tests change.
