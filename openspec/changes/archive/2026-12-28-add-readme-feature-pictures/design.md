## Context

The existing pictures of the README are taken on the test harness (`docs/design-notes.md`, "the pictures of the screen in the README"), not in the real Obsidian. The harness renders Markdown with a very small stand-in that knows neither strikethrough nor Markdown links, and has no file list to drag from.

## Decisions

- **Taken on a copy of the harness, outside the repository.** The plugin's `src/` and `styles.css` are used as they are; only the stand-in for Obsidian's Markdown rendering is replaced by a fuller one (markdown-it with highlight, Prism for code) and the page's CSS imitates what Obsidian's default light theme puts on rendered Markdown (the accent bar of quotes, the background of code, underlined links, the colors of code). Nothing is added to `test/` or to the dependencies, because the pictures are retaken rarely and the second restructuring is changing `test/` now.
- **The file list in the animation is a stand-in.** It only shows where the drag starts. The drop is the same path the interaction tests use (`app.dragManager` and drag events). The pointer, the halo around it, the ring on a click, the label of the dragged file and the "Ctrl + wheel" caption are drawn over the page by the filming script; they are not part of the plugin.
- **GIF in `assets/`, linked from the README** (the author, 2026-12-28). GitHub plays a video in a README only when it was uploaded through the web editor, not from a path in the repository; an animated GIF needs nothing outside the repository. 800 px wide, 15 frames a second, about 1.5 MB each.
- **One set per language**, as with `screenshot.png` and `screenshot.ja.png`: `blocks` (`.png`, `.ja.png`) and `media` (`.gif`, `.ja.gif`).
- **Sample content.** Book titles and quotations from works in the public domain, well-known English-language classics in the English picture and Japanese classics in the Japanese one; the sample video is a drawn sunrise made with a canvas, without sound.
- **Sizes.** The still is taken at twice the pixel density and placed with `width` set to its CSS width. Three separate stills were made first and replaced by one map holding all three kinds.

## Risks

- The pictures are an imitation of Obsidian's theme, so details (the exact colors of code, the mark after an outside link) can differ from the real app. They show the shape of the nodes, which comes from the plugin's own CSS.
