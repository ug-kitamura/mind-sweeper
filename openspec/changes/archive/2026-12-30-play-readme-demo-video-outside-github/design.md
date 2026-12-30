## Context

- GitHub plays a video in a README only when it is the address of a file uploaded through GitHub's editor, on a line of its own. It removes `<video>` elements and `style` attributes from a README, and does not honor `hidden`.
- Obsidian's community plugin page draws the README's HTML more literally: a bare address is a link, a `<video>` element is a player.

## Decisions

- Both forms are written, the uploaded address first, wrapped in `<div hidden style="display:none">` with an empty line before and after the address (GitHub needs the address to be a paragraph of its own). Each place then shows exactly one player.
- The `<video>` element uses absolute addresses on `raw.githubusercontent.com/…/HEAD/assets/…` for `src` and `poster`, because a page outside GitHub cannot resolve a path relative to the repository. It has `controls`, `preload="metadata"` (the 3.5 MB file is not fetched until someone plays it) and `width="100%"`. The poster is the picture of the screen already in `assets/` (`screenshot.png`, `screenshot.ja.png`).
- The copies in `assets/` are the same videos as the uploaded ones, written again without re-encoding so that the index is at the front of the file (playback can start before the whole file has arrived) and without metadata tags.
- The earlier scenario about a video file kept in the repository keeps its name and now says that both forms are kept (a modified requirement cannot drop a scenario).

## Risks

- Two copies of each video must be replaced together when the video is retaken. The design notes say so.
- How Obsidian's page and the plugin screen in the app show the section can be seen only after the change is on the default branch (they read `HEAD`). If the hidden block shows there, or the player does not, it is corrected by a later change.
- The repository grows by about 7 MB, and by as much again each time the video is retaken.
