## Why

The demo video in the README is written as the address of a file uploaded through GitHub's editor. GitHub shows a player for it, but Obsidian's community plugin page shows only a plain link (the author saw this on 2026-12-30). People who look for a plugin mostly read that page, so the video should play there too.

## What Changes

- "Demo" in both READMEs holds the video in two forms: the uploaded address, inside a block marked as hidden, and a `<video>` element that points at a copy of the same video kept in `assets/`. GitHub ignores the hidden mark and drops the `<video>` element, so it shows the player of the uploaded file; a page that draws the README's HTML as written hides the first and shows the second.
- The two videos are added to the repository as `assets/demo.mp4` (English) and `assets/demo.ja.mp4` (Japanese), about 3.5 MB each.

## Impact

- Spec `documentation`: "The README has a demo video" is modified (two forms; a copy in `assets/`).
- Files: `README.md`, `README.ja.md`, `assets/demo.mp4`, `assets/demo.ja.mp4` (new), `docs/design-notes.md`.
- No code, styles or tests change.
