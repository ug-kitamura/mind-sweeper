# Candidates for improvement

Candidates for the future that have not been decided yet. When starting one, write the openspec change (proposal, design, spec deltas, task list) first.
The notes of what was decided in the early interviews are in "後続の変更" of `openspec/changes/archive/2026-12-20-add-freemind-style-editing/design.md` (in Japanese).

- Stage 3 leftovers: a dark red, and opening as a map a note that was last opened as a map (icons, range formatting, and thumbnails of images and videos are done)
- A setting for the thumbnail size; making reduced copies to lighten loading
- A setting for where imported files are copied (an option that follows Obsidian's "Default location for new attachments"). Copying large files (currently the whole file is read into memory)
- Export: a PDF with selectable text (using Electron's printing), an option to export everything behind folds too, a setting for the destination folder, speed on large maps (300 nodes take 7 seconds)
- Getting listed among the community plugins: `versions.json`, the first release, the submission
- Tablets: viewing and presenting a map on an iPad (the first release is desktop only, `isDesktopOnly: true`). Needs checking in the real mobile app, and touch operation (pinch zoom, dragging by long press)
- For the `[[` suggestions: specifying headings, blocks and aliases, and the inputs of code, quotes and tables
- Reading setext headings (the form with `===` or `---` on the next line) as headings
