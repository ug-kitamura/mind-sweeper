## Why

When the text of a node embeds something that is not an image or a video (`![[Note]]`, `![[Note#Heading]]`, `![[paper.pdf]]`, `![[talk.mp3]]` …), Obsidian's renderer draws the whole content of the target inside the node (issue #111, seen by the author in 0.3.0). The size of the node then depends on another file, which can change without the map knowing; a note can embed itself; a long note makes one huge node; and what appears there cannot be selected, folded or edited as nodes. The author wants this not to happen, because it can cause problems that are hard to foresee.

The author decided how it is shown instead (2026-12-30): as an ordinary link, with no mark that tells it was an embed.

## What Changes

- An embed whose target is not an image, a gif or a video is shown on the map as a link to the target, the way `[[Note]]` is. Its content is never drawn in a node. This holds in heading, bullet, numbered and text nodes and inside tables and quotes.
- It is for display only. The file, the input field and Obsidian's own views keep `![[Note]]`.
- The Markdown form `![text](Note.md)` is treated the same way.
- An image or video embed written in the Markdown form whose path has a pair of parentheses (`![](photo%20(1).png)`) is now read, so it gets its thumbnail as the spec already asks. Until now it was missed and drawn at full size by Obsidian; without this it would turn into a link.
- The name offered for an exported branch no longer starts with a stray `!` when the node embeds a note.

Unchanged: thumbnails of images, gifs and videos; an image or video embed whose file is not found (drawn by Obsidian as before; there is no content to draw); embeds of outside addresses (`![](https://…)`), code and comments.

## Impact

- Specs: `obsidian-integration` (how an embed is shown as a link), `media` (parentheses, escaped `!`), `export` (the name).
- Code: `src/domain/media.ts` (one reading of all embeds), `src/domain/links.ts` (embed to link), `src/domain/names.ts`, `src/ui/parts/node-renderer.ts`.
- Tests: `test/markdown.test.ts`, `test/e2e/media.cjs`, and `test/obsidian-mock.ts`, whose renderer learns to expand embeds as Obsidian does.
- Documents: `docs/design-notes.md`, `docs/verification.md`, `README.md` and `README.ja.md` (one sentence each).
- No wording, no setting.
