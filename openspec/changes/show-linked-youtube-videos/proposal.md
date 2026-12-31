## Why

Two things the author found while checking 0.3.1 (2026-12-31):

1. A YouTube video gets a thumbnail only when it is written as an embed, with a `!`. In a note one usually writes the address as it is, or a link `[text](address)`. The form the author tried, `![[address]]`, shows an error in the note itself.
2. In the viewer `Ctrl` + wheel resizes the picture of a YouTube video, but no longer once it plays. A video file can be resized while it plays.

## What Changes

- An address of a YouTube video, as it is or in a link, stays the link it is today, and a thumbnail is added after it. Only YouTube: the addresses of pictures and video files elsewhere stay links alone. This replaces the author's decision of the same day, "only embeds".
- `Ctrl` + wheel over YouTube's player resizes it while it plays, also after a click in the player. Not below 200px in height, the least that YouTube allows.
- After a click in the player the keys of the viewer go on working (`Esc`, `←`, `→`), and `Space` pauses and plays, as for a video file.
- The README says that a map with such an address loads the picture from YouTube when it is opened.

## Impact

- Specs: `media`, `documentation`.
- Code: `src/domain/links.ts`, `src/domain/media.ts`, `src/domain/names.ts` (a shared helper), `src/ui/parts/node-media.ts`, `src/ui/widgets/viewer.ts`, `src/ui/widgets/youtube.ts`.
- Tests: `test/markdown.test.ts`, `test/e2e/media.cjs`, `test/obsidian-mock.ts` (it now draws `[text](https://…)` as a link).
- Documents: `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`.
