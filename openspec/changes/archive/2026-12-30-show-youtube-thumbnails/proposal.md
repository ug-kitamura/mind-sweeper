## Why

A YouTube address embedded in a node (`![](https://www.youtube.com/watch?v=…)`) is handed to Obsidian's renderer, which puts a player inside the node: a large box, unlike every other video on the map, whose clicks and keys are not the map's. The author asked for a thumbnail with a play mark instead, as videos of the vault have, and for thumbnails of pictures and videos on the web (2026-12-31).

Pictures and videos at outside addresses that end in an image or video extension already get a thumbnail when they are embedded. YouTube is what is missing.

## What Changes

- An embed of a YouTube video is shown as a thumbnail with a ▶ over it, in the same places and the same size as other thumbnails.
- A click opens the viewer: the picture of the video, large, with a ▶. Pressing it plays the video in YouTube's own player. When YouTube refuses to play it there (a video that may not be played elsewhere, a device where the player fails), the browser opens it by itself. Nothing is added to the viewer.
- Nothing is asked of YouTube's player before the ▶ is pressed. The thumbnail is one picture loaded from YouTube's picture server.
- The README names this network access.

Decided by the author (2026-12-31): only embeds, written with the `!`, get a thumbnail. An address that is only pasted, and a link `[text](address)`, stay links. No button for the browser; it opens by itself when the video cannot be played.

## Impact

- Specs: `media`, `documentation` (the sentence on network use), `export` (a picture that cannot be read is left out alone).
- Code: `src/domain/media.ts`, `src/ui/parts/node-media.ts`, `src/ui/widgets/viewer.ts`, `src/ui/widgets/youtube.ts` (new), `src/ui/widgets/export-image.ts`, `styles.css`.
- Tests: `test/markdown.test.ts`, `test/e2e/media.cjs` (with the network answered by the test, never the real one).
- Documents: `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md`.
- Built on `findEmbeds` of the change `show-embeds-as-links` (#114), so it follows that pull request.
