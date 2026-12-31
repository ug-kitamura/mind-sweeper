## Context

`findMedia` reads embeds. Bare addresses are made links by `autolink`, for display only. The viewer listens to the wheel on its own element; YouTube's player is an `<iframe>` of another site, and what happens over it is never told to the page around it.

## Decisions

### 1. Which links count

What the map shows as a link and leads to a video (`youtubeVideo`): a bare address, `<address>` and `[text](address)`, by the same rules as `autolink` (where the address ends, not right after a letter). Not in inline code, comments, code blocks, HTML tags, `[[…]]` and escaped links, which are not links on the map.

`findYouTubeLinks` returns each as a `MediaRef` with an empty range right after the link. So nothing of the text is replaced, and the thumbnail falls into place by what is there for embeds (decision 5). An embed of a YouTube video is given an empty range too, and `embedsToLinks` turns it into a link.

Two links to one video in a node give two thumbnails: each stands for what is written.

### 2. More is asked of YouTube

Until now only a `!` made the map contact another site. Now opening a map asks YouTube for the picture of every video whose address is in it. This is what the author asked for; the README says it. Nothing else is loaded until ▶ is pressed.

### 3. Resizing while it plays

Considered:

- A see-through layer over the player that catches the wheel: YouTube's rules (Required Minimum Functionality) forbid anything in front of the player, and the layer would have to let clicks through.
- Buttons for larger and smaller: the author wants nothing added to the viewer, and a video file has none.
- Chosen: while `Ctrl` (`Cmd`) is held, the player is given `pointer-events: none`. The wheel then falls through to the box behind it, which is the page's own. Nothing is laid over the player, and without `Ctrl` it has all clicks and the wheel.

The page hears of `Ctrl` only while it has the focus, and a click in the player takes the focus away. So the viewer takes it back after a click. That also gives back `Esc` and the arrows, which used to do nothing until a button of the viewer was pressed. The price is that the keys of YouTube's player (`F`, `K`, `M`, …) do not work after a click; and `Space`, which people press to pause, has to be passed on. It is sent as `pauseVideo` or `playVideo`, by the state the player told last (`infoDelivery`, over the same messages as its errors).

Only where there is a mouse (`any-hover: hover`): a finger has no `Ctrl`, and taking the focus could disturb the player on a phone. A player reached with `Tab` keeps the focus. The viewer notices the click by the `blur` of its window, not by the pointer: a pointer that enters the player from the page is not always reported (seen in Chromium).

A pinch on a touchpad comes as a wheel with `Ctrl` that no key announced, so over the playing video it goes to the player. Beside the video it resizes.

### 4. The least size

YouTube asks for at least 200 x 200 px. The limit of the viewer (320 x 144) would make a 16:9 video 256 x 144. So a YouTube video stops at 200px in height, also before it plays, so that it does not jump when it starts. Where the screen is lower than that, the screen decides.

### 5. Where thumbnails stand

The rules are the author's (2026-12-31): nothing but the thumbnails when there is no text, else a new line at the end; text and thumbnails to the left; in a table at the end of the cell; several side by side, four to a row; a YouTube video always with the text of its link.

- Decided here: a quote is treated as one text, so its thumbnails are at the end of the whole quote (the outermost one), not of each line. Until now they stood in the sentence.
- The thumbnails start where the text starts, not at the bullet or the icon.
- A line of a table or a quote that held nothing but an image is taken away, or an empty line would be left.
- In a cell too narrow for four, a row wraps earlier; a cut thumbnail would be worse.
- The node becomes a CSS grid when it has thumbnails, so nodes without them, nearly all of a large map, stay as they are and no element is added to them.
- Each row is an element of its own. One wrapping box could not be as wide as four thumbnails and no wider: its width would be that of all of them side by side.

## Risks

- Whether YouTube's own menus (quality, subtitles) stay open when the focus leaves the player is for the real one to show (`docs/verification.md`, 58).
