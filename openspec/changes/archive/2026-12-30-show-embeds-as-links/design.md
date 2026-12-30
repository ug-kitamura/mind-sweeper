## Context

`NodeRenderer.sync` hands the text of a node to `MarkdownPort.renderMarkdown` (`MarkdownRenderer.render`), which resolves every embed it finds and draws the target. Before that, `NodeMedia.mediaOf` takes out what `findMedia` reads: embeds whose path has the extension of an image, a gif or a video and whose file exists. Everything else reaches the renderer with its `!`.

The text for the renderer is already rewritten for display at the same place: comments become markers (`markComments`) and bare addresses become `<…>` (`autolink`), line by line outside code fences in tables and quotes (`mapProseLines`). The file is not touched by any of this.

## Goals / Non-Goals

**Goals**

- No content of another file (or of the same note, `![[#Heading]]`) is ever drawn in a node through an embed.
- What is shown reads and behaves as the link to the same target.
- Images and videos that are shown today are shown as well or better afterwards.

**Non-Goals**

- Embeds of outside addresses, `![](https://…)`. When the address has no image extension nothing tells an image (`https://picsum.photos/200`, a badge) from a page, and most are images; turning them into links would take away pictures that show today. Obsidian draws a player for a few sites (YouTube) there; that stays as it is, and is told to the author.
- An image or video embed whose file is not found. `openspec/specs/media` says it is shown as before, and there is no file whose content could be drawn.
- Content that plugins draw from code blocks (queries and the like).

## Decisions

### 1. Rewrite the text before rendering, not the elements after

`![[Note]]` becomes `[[Note]]` in the text given to the renderer. Removing the drawn embed afterwards was not chosen: by then Obsidian has read the target and started drawing it (asynchronously, with its own children and players), and it would rely on how Obsidian marks up embeds. The link that results is Obsidian's own, so clicking, `Ctrl`+click, hovering, the color of a target that does not exist, and a presentation (where links do not open) need nothing new.

### 2. One reading of embeds, shared by thumbnails and links

`findEmbeds(text)` in `domain/media.ts` reads every embed of both forms outside inline code, with its `kind` (null when neither an image nor a video). `findMedia` is the ones with a kind; `embedsToLinks` in `domain/links.ts` rewrites the ones without. With one pattern no embed can fall between the two: whatever is not a thumbnail is a link, except the two cases named above, which are left as written on purpose.

The kind is decided by the extension alone, as before. So a file that Obsidian could play but that `media` does not list (`mkv`, audio) is a link.

The shared pattern changes the reading of images in a few small ways, all towards what Obsidian does:

- A path in the Markdown form may hold a pair of parentheses (`photo%20(1).png`, the name a browser gives a second download). The old pattern stopped at the first `)`.
- An embed whose `!` is escaped (`\![[Note]]`, an odd number of backslashes before it) is not an embed. Taking out its `!` would leave `\[[Note]]`, which is no longer a link.
- In the Markdown form too, what follows `#` is not part of the path (`![](clip.mp4#t=3)`). Until now it hid the extension, so this video, drawn by Obsidian today, would have turned into a link; and `![](Note.md#a.png)` counted as an image that is not found, so the note would have been drawn.
- In the Markdown form the text may hold a pair of brackets (`![Plan [1]](Note.md)`), and the title may be in `'…'` or `(…)`. Obsidian reads these as embeds, so they must not be missed.

`![[#Heading]]` and `![[#^block]]` (the note itself) are read too; the old pattern asked for a file name. `![[]]` is not an embed.

Three details of the reading, found in the first review:

- A single `]` may stand in the target and in the text of `![[…]]` (`![[Note#[WIP] plan]]`, `![[Note|[draft] plan]]`): the embed ends at the first `]]`. `[[` may not stand in it, so that `![[a] and ![[b]]` is read as the embed of "b".
- In the Markdown form only the white space of Markdown (space, tab, line break) ends the path. JavaScript's `\s` also holds the full-width space of Japanese file names and the narrow no-break space that macOS writes in the names of screenshots.
- Inline code is a run of backticks up to the next run of the same length, and an escaped backtick opens none. Otherwise two stray backticks hide an embed between them.

### 3. What the link reads

- `![[target]]` and `![[target|text]]`: the `!` is dropped and the rest stays, so the link reads exactly as `[[target]]` or `[[target|text]]` does.
- A size is not a text: `![[Drawing.excalidraw|800]]`, `|600x400`, and a size after a text (`|Plan|800`) are widths for the embed. As a link the node would read "800". The size is dropped, also with the escaped `\|` of a table.
- `![text](Note.md)` becomes `[text](Note.md)`, again without a size (`![Plan|300](…)`, `![300](…)`). When no text is left, `[](Note.md)` would be an invisible link, so the name of the file is written: the last part of the path, decoded, without `.md`, with the characters that Markdown would read escaped. For `![](#Heading)`, the heading.

- When a `!` stands right before the embed (`Wow!![[Note]]`), taking out one `!` would leave `![[Note]]`, an embed again. The first `!` is then escaped (`Wow\![[Note]]`), which reads "Wow!" and the link.

Everything else in the embed (the path, `<…>`, a title) is copied as it is.

### 4. Where it is applied

In `node-renderer.ts`, in the two places that call `autolink`, after `markComments` (so an embed inside a comment is shown as written) and before `autolink` (which skips links). In tables and quotes that is inside `mapProseLines`, so code fences in a quote are left alone. Code and comment nodes do not pass there. `mapProseLines` has to agree with Markdown on where a fence ends, because an embed on a line that is wrongly taken for code is drawn. So it follows the rules of CommonMark: a fence of backticks has no backtick after its opening run (`` ```x``` `` at the start of a line is inline code), it closes only with the same character, at least as long, with nothing after it, and it ends when the quote it stands in ends; four or more spaces before the run make it no fence. A fence in a list item inside the quote (`` > - ``` ``) is counted from the text of the item and ends with it; when a deeper item ends, the item around it counts again. The readers of the parser (`isFenceOpen`, `FENCE_CLOSE`, `parseItem`) are used for this. Thumbnails and bare addresses, which use the same function, gain the same.

`exportName` removes link syntax to make a file name; it goes through `embedsToLinks` first, after the media is removed. For the links this makes, it also reads a path with a pair of parentheses to its end and takes out the backslash of escaped characters; ordinary links gain the same.

Search reads the text of the node as written (`![[Note]]` is found by "Note", and by "![["), as it does for links. An export draws what the map shows, so the link.

## Risks / Trade-offs

- Someone may have liked to see the note inside the node → decided by the author. The note opens with a click, and Obsidian's own views still expand it.
- The test page has no real renderer → `test/obsidian-mock.ts` gets one that expands `![[…]]` and `![](…)` into a box, so that a test fails when an embed reaches it. How the real Obsidian draws the results is added to `docs/verification.md`.
- An embed in a form that is not read (a reference, `![text][ref]`, raw HTML, or, in the Markdown form, two levels of brackets in the text or of parentheses in the path, or an escaped quote in the title) still goes to the renderer. A node is rendered alone, without the definitions of the note, so a reference has no target there.
