# media Specification

## Purpose
Shows image and video embeds in node text as thumbnails and enlarges them on click. Switching to the previous or next one also moves the map to that node.

## Requirements

### Requirement: Reading image and video embeds
Image and video embeds MUST be read in the text of heading, bullet, numbered and text nodes, and inside tables and quotes. What is read MUST be Obsidian embeds (`![[path]]`, with or without `|width` or `#…`) and Markdown images (`![text](path)`) whose path has the extension of an image (png, jpg, jpeg, webp, svg, bmp, avif), a gif or a video (mp4, webm, mov, m4v, ogv). The case of the extension does not matter. Those inside inline code (`` `…` ``) MUST NOT be read. A file not found in the vault MUST NOT be treated as an embed and MUST be rendered as text as before. The root (the file name) and the inside of code blocks MUST be excluded. Inside a table, the `\` before `|` (`![[figure.png\|200]]`) MUST NOT be part of the path. Reading embeds MUST NOT change the file.

#### Scenario: Obsidian embed
- **WHEN** there is a node `- Structure diagram ![[diagram.png]]` and `diagram.png` is in the vault
- **THEN** the text of the node is "Structure diagram" and the thumbnail of the image follows it. The file does not change

#### Scenario: Markdown image
- **WHEN** there is a text node `![Structure](img/diagram.jpg)`
- **THEN** the thumbnail of the image appears

#### Scenario: File not found
- **WHEN** there is a node `![[missing.png]]` and that file is not in the vault
- **THEN** no thumbnail appears and it is shown as before

#### Scenario: Inside code
- **WHEN** there is a node `` Write `![[diagram.png]]` ``
- **THEN** no thumbnail appears and it stays as text

#### Scenario: Inside a table
- **WHEN** there is a table with `![[diagram.png]]` written in a cell
- **THEN** the thumbnail of the image appears in that cell

#### Scenario: Inside a code block
- **WHEN** `![[diagram.png]]` is written inside a code block
- **THEN** no thumbnail appears and it stays as text

### Requirement: Thumbnails
An embed that was read MUST be shown as a small thumbnail (72px high, at most 160px wide, keeping the aspect ratio), and the embed MUST be left out of the text shown. Thumbnails of videos and gifs MUST NOT move and MUST have a ▶ mark over them; images have no mark. While editing, the thumbnails MUST be hidden and the input MUST show the original text. Once the size of a thumbnail is known, the nodes MUST be laid out again.

#### Scenario: Video
- **WHEN** the node `- Demo ![[demo.mp4]]` is shown
- **THEN** the thumbnail of the first frame of the video appears with a ▶ over it. It does not play

#### Scenario: gif
- **WHEN** the node `- Operation ![[operation.gif]]` is shown
- **THEN** a still thumbnail appears with a ▶ over it

#### Scenario: Start editing
- **WHEN** the node `- Structure diagram ![[diagram.png]]` is selected and `F2` is pressed
- **THEN** the input shows `- Structure diagram ![[diagram.png]]` and the thumbnail is hidden

#### Scenario: Inside a quote
- **WHEN** the quote node `> As in the figure ![[diagram.png]] shown here` is displayed
- **THEN** the quote reads "As in the figure shown here" and the thumbnail is below that text, inside the quote

### Requirement: Modal for enlarged viewing
Clicking a thumbnail MUST open a modal over the whole window and show that image or video at a size that fits the screen. A video MUST NOT play when opened; a ▶ button MUST be shown at the center over the first frame. Pressing the ▶ or the video MUST start playback and show the playback controls. `Space` MUST also toggle play and pause. A gif MUST be shown moving. The backdrop of the modal MUST be a very pale gray so that the map behind stays visible. The image or video MUST be distinguishable from the map by a background-colored base and a shadow. The modal MUST show a close button at the top right, the file name and "current / total". The close button, a click outside the image or video, and `Esc` MUST close it. On closing, focus MUST return to the map. While the modal is open, the key operations of the map (moving with arrows, `Delete` and so on) MUST NOT work. Opening MUST NOT change the view position of the map.

#### Scenario: Open and close an image
- **WHEN** the thumbnail of an image is clicked, and the close button at the top right is pressed
- **THEN** the image appears large in the modal, and closing returns to the map, where the arrow keys move around

#### Scenario: Click outside
- **WHEN** the area outside the image in the modal is clicked
- **THEN** the modal closes

#### Scenario: Video
- **WHEN** the thumbnail of a video is clicked
- **THEN** the modal shows the first frame of the video and a ▶ at the center. Playback does not start

#### Scenario: Play a video
- **WHEN** the ▶ at the center is pressed in the modal of a video
- **THEN** the ▶ disappears, the video plays and the controls appear. The modal does not close

#### Scenario: The map behind
- **WHEN** the modal is opened
- **THEN** the nodes of the map behind can be read through the pale backdrop

#### Scenario: Keys while the modal is open
- **WHEN** `Delete` is pressed while the modal is open
- **THEN** no node of the map is deleted

### Requirement: Switching to previous and next
The modal MUST show previous and next buttons, and the `←` and `→` keys MUST switch too. The order MUST be all images and videos of the map in document order, without distinguishing images from videos. Those in nodes inside folded branches MUST be included. When one node has several, they MUST be in the order written (also inside tables and quotes). After the last it MUST wrap to the first, and before the first to the last. When there is only one in total, the previous and next buttons MUST NOT be shown. On switching, in the map behind, the folded ancestors of the node that has that image or video MUST be unfolded, and the node MUST be selected and placed at the center of the screen. The zoom MUST NOT change. Even if a thumbnail in the unfolded branch loads later and changes the size of nodes, that node MUST stay at the center of the screen. When switching away from a video, playback MUST stop.

#### Scenario: Next
- **WHEN** the next button is pressed in the modal of the first image
- **THEN** the next image or video in document order appears and the number becomes "2 / 4"

#### Scenario: The map behind
- **WHEN** `→` is pressed while the next image is inside a folded heading
- **THEN** the heading unfolds, the node with that image is selected and at the center of the screen, and the zoom is unchanged

#### Scenario: Wrap around
- **WHEN** `→` is pressed in the modal of the last image
- **THEN** the first image appears

#### Scenario: Only one
- **WHEN** the thumbnail is clicked in a map with only one image
- **THEN** the modal shows no previous and next buttons

### Requirement: Resizing in the modal
Turning the wheel up or down while holding `Ctrl` (`Cmd` on Mac) over the image or video in the modal MUST enlarge or shrink it, keeping the aspect ratio. The maximum MUST be the largest size that fits the screen (the full frame used when opening; it may exceed the original pixels). The minimum MUST be the size that fits twice the thumbnail frame (320px wide, 144px high), or, for a YouTube video, 200px in height where the screen allows it.

#### Scenario: Shrink
- **WHEN** the wheel is kept turning down while holding `Ctrl` in the modal of an image
- **THEN** the image shrinks and stops at the size that fits a frame 320px wide and 144px high

#### Scenario: Enlarge
- **WHEN** the wheel is kept turning up while holding `Ctrl` in the modal of a small image
- **THEN** the image grows and stops at the largest size that fits the screen

#### Scenario: Switching resets it
- **WHEN** after resizing, the next image is shown and then the original one again
- **THEN** it appears at the size it had when first opened

#### Scenario: The map does not change
- **WHEN** the wheel is turned with `Ctrl` in the modal
- **THEN** the zoom of the map behind does not change

#### Scenario: Shrink a YouTube video
- **WHEN** the wheel is kept turning down while holding `Ctrl` in the modal of a YouTube video
- **THEN** it stops at 200px in height

### Requirement: Size of the ▶ on a video in the modal
The ▶ shown at the center of a video in the modal MUST be proportional to the visible size of the video. The diameter of the circle MUST be 16% of the shorter visible side of the video and MUST NOT be smaller than 24px. The triangle inside MUST scale at the same ratio as the circle. When the video is resized with `Ctrl` + wheel, when the window size changes and when the video loads and its size becomes known, the size of the ▶ MUST change with it. The ▶ MUST be at the center of the video at any size.

#### Scenario: Shrinking also shrinks the ▶
- **WHEN** the video is made smaller by turning the wheel down while holding `Ctrl` in the modal of a video
- **THEN** the ▶ becomes smaller too, with a diameter of 16% of the shorter side of the video

#### Scenario: At the smallest
- **WHEN** the video is made as small as possible (the size that fits a height of 144px)
- **THEN** the diameter of the ▶ does not go below 24px and it is at the center of the video

#### Scenario: Enlarging also enlarges the ▶
- **WHEN** a video that was made small is enlarged by turning the wheel up while holding `Ctrl`
- **THEN** the ▶ becomes larger too

### Requirement: Thumbnails shown again
Once a thumbnail of a vault file has been shown, a reduced copy of it MUST be kept in memory while the map is open. When the same thumbnail is drawn again (unfolding, "Expand all", after editing the node), it MUST be drawn from that copy in the same frame as its node, at its final size. Copies MUST NOT be written to disk, at most 200 MUST be kept (the least recently used go first), and a file that changed MUST get a new copy.

#### Scenario: Unfold a branch whose pictures were shown before
- **WHEN** a branch with image thumbnails is folded and unfolded again
- **THEN** the thumbnails are there in the first frame that shows the nodes, at the same size as before, and the nodes do not change size afterwards

#### Scenario: Videos and gifs
- **WHEN** a branch with a video thumbnail and a gif thumbnail is folded and unfolded again
- **THEN** both thumbnails are there in the first frame, each with a ▶ over it

#### Scenario: A thumbnail drawn from a copy opens the modal
- **WHEN** a thumbnail that was drawn from a copy is clicked
- **THEN** the modal opens and shows the original image, not the reduced copy

#### Scenario: Export
- **WHEN** the map is exported while an image thumbnail is drawn from a copy
- **THEN** the thumbnail is in the exported picture

#### Scenario: The first time
- **WHEN** a thumbnail is shown for the first time since the map was opened
- **THEN** it appears as before, once the image has loaded

#### Scenario: Outside addresses
- **WHEN** a node embeds an image at an outside address (`https://…`)
- **THEN** no copy is kept and the image is loaded from that address each time, as before

### Requirement: Reading the previous and next ahead in the modal
While the modal is open, the image or gif just before and just after the one shown (in the order of switching) MUST be read and decoded ahead, once the one shown has loaded, so that switching to it shows it at once. The one shown before a switch MUST stay ready too. Videos MUST NOT be read ahead, and an image at an outside address (`https://…`) MUST NOT be requested before it is shown. No more than the previous and the next MUST be kept, and all of it MUST be dropped when the modal closes.

#### Scenario: Next
- **WHEN** the modal shows an image, the next one is an image of the vault, and `→` is pressed after a moment
- **THEN** the next image is already loaded when it appears

#### Scenario: Back
- **WHEN** `→` and then `←` are pressed in the modal of an image
- **THEN** the first image is already loaded when it appears again

#### Scenario: A video is next
- **WHEN** the modal shows an image and the next one is a video
- **THEN** the video is not read until it is switched to, and then shows its first frame and a ▶ as before

#### Scenario: An outside address is next
- **WHEN** the modal shows an image and the next one is an image at an outside address
- **THEN** nothing is requested from that address until it is switched to

#### Scenario: Close
- **WHEN** the modal is closed
- **THEN** nothing read ahead is kept

### Requirement: The copy of a video is made even when its first frame is late
The reduced copy of a video thumbnail is made from the first frame the video shows. When that frame cannot be read yet at the moment the video has loaded, it MUST be asked for again shortly, a few times, and the copy MUST be kept once the frame can be read. After the last try nothing is kept, and the thumbnail is loaded the usual way the next time it is drawn.

#### Scenario: The first frame of a video is not readable at once
- **WHEN** a video thumbnail has loaded but its first frame cannot be read at that moment
- **THEN** the frame is asked for again a moment later, the copy is kept, and the next time the thumbnail is drawn it is drawn from the copy

### Requirement: Paths with parentheses or a part, and escaped embeds
The path of a Markdown image (`![text](path)`) MUST be read to its end also when it holds a pair of parentheses. What follows `#` in it MUST NOT be part of the path, as in `![[path#…]]`. An embed whose `!` is escaped with a backslash (`\![[diagram.png]]`) MUST NOT be read as an embed.

#### Scenario: Parentheses in the name
- **WHEN** there is a node `![](photo%20(1).png)` and `photo (1).png` is in the vault
- **THEN** its thumbnail appears

#### Scenario: A part of a video
- **WHEN** there is a node `![](clip.mp4#t=3)` and `clip.mp4` is in the vault
- **THEN** its thumbnail appears

#### Scenario: Escaped
- **WHEN** there is a node `\![[diagram.png]]`
- **THEN** no thumbnail appears

### Requirement: Thumbnails of YouTube videos
Beside the embeds whose path has the extension of an image, a gif or a video, an embed (`![text](address)`) whose address is a YouTube video (`youtube.com/watch?v=…`, `/shorts/…`, `/live/…`, `/embed/…`, `youtu.be/…`) MUST be shown as a thumbnail with a ▶ over it, wherever embeds of images and videos are read, and no player may appear in the node. A YouTube address that is not a video (a channel, a playlist) MUST be shown as before.

#### Scenario: Embed of a YouTube video
- **WHEN** the node `- Talk ![](https://www.youtube.com/watch?v=abcdefghijk)` is shown
- **THEN** the text is "Talk" and the address as a link, the picture of the video is below it as a thumbnail with a ▶, and there is no player in the node

### Requirement: A YouTube thumbnail without its picture
When the picture of a YouTube video cannot be loaded, or YouTube has none, the thumbnail MUST still appear, at its usual size and with its ▶, and MUST open the viewer.

#### Scenario: Offline
- **WHEN** the same node is shown without a network
- **THEN** a frame of the size of a thumbnail with a ▶ is there, and a click on it opens the viewer

### Requirement: Addresses that are not embeds stay links
An address written without the `!`, pasted as it is or as a link `[text](address)`, MUST stay a link. It MUST NOT get a thumbnail when it leads to an image or a video file, or to a YouTube page that is not a video.

#### Scenario: A pasted address
- **WHEN** the nodes `https://example.com/photo.jpg` and `[photo](https://example.com/photo.jpg)` are shown
- **THEN** each is a link, with no thumbnail, and nothing is requested from that site

### Requirement: YouTube videos in the viewer
In the viewer a YouTube video MUST first be shown as its picture with a ▶ at the center. Only pressing the ▶ or the picture, or `Space`, MUST load YouTube's player and play the video, from the start time in the address if it has one. While it plays, `Space` MUST pause it and play it on, as for a video file. Switching to another item and closing MUST remove the player.

#### Scenario: Open and play
- **WHEN** the thumbnail of a YouTube video is clicked, and then the ▶ in the viewer
- **THEN** the viewer first shows the large picture, and after the second click the video plays in the viewer

#### Scenario: Switch away while it plays
- **WHEN** the next button is pressed while the video plays
- **THEN** the next image or video is shown and the sound of the YouTube video stops

#### Scenario: Pause
- **WHEN** `Space` is pressed while the video plays, and pressed again
- **THEN** the video pauses, and then plays on

### Requirement: Name of a YouTube video
In place of a file name, the viewer MUST show the text of the embed or the link, without its formatting, or "YouTube" when it has none. The viewer MUST show nothing for a YouTube video that it does not show for other videos.

#### Scenario: Without a text
- **WHEN** the viewer shows the video of `![](https://youtu.be/abcdefghijk)`
- **THEN** the name is "YouTube", and there is no button that a video of the vault does not have

### Requirement: A YouTube video that cannot be played opens in the browser
When YouTube's player tells that it cannot play the video, the address written in the note MUST open in the default browser by itself, once, and the viewer MUST go back to the picture with the ▶. Pressing the ▶ of that video again MUST open the browser at once, without trying the player. When the viewer was closed or switched before the player told it, nothing MUST open.

#### Scenario: The owner does not allow it to be played elsewhere
- **WHEN** the ▶ is pressed and YouTube's player reports that the video cannot be played in other places
- **THEN** the video opens in the browser, and the viewer shows its picture with the ▶ again

#### Scenario: Press again
- **WHEN** the ▶ of that video is pressed again
- **THEN** the browser opens at once and the player is not loaded

#### Scenario: Closed before the answer
- **WHEN** the viewer is closed before the player reports it
- **THEN** no browser opens

### Requirement: Size of a YouTube video on a narrow screen
In the viewer a YouTube video MUST be 16:9 and fit the screen. On a screen as narrow as a phone held upright it MUST use nearly the whole width, so that the controls of the player can be used, and the buttons for previous and next MUST NOT cover it.

#### Scenario: A phone held upright
- **WHEN** the viewer shows a YouTube video on a screen 390px wide
- **THEN** the video is at least 360px wide, and the buttons for previous and next and the name are all on the screen, none over the video

### Requirement: Places of thumbnails
The thumbnails of images, gifs, video files and YouTube videos MUST all stand by one rule. When a node has a text, they MUST be below it, starting at the left edge of the text; without a text they MUST take its place. In a table they MUST be at the end of the cell they are written in, below its text, and in a quote at the end of the quote.

#### Scenario: With a text
- **WHEN** the node `- Before ![[a.png]] and ![[b.png]] after` is shown
- **THEN** the text reads "Before and after", and both thumbnails are side by side below it, the first starting where "Before" starts

#### Scenario: Without a text
- **WHEN** the node `- ![[a.png]]` is shown
- **THEN** the thumbnail stands right after the bullet, with no empty line above it

#### Scenario: A cell of a table
- **WHEN** a cell holds `Above ![[a.png]] below`
- **THEN** the cell reads "Above below", and the thumbnail is under that text at the left of the cell, also when the column is centered

#### Scenario: A line of a quote that holds only an image
- **WHEN** the second of three lines of a quote is `> ![[a.png]]`
- **THEN** the quote shows the first and the third line with no empty line between them, and the thumbnail below them

### Requirement: Rows of thumbnails
Several thumbnails of one node, one cell or one quote MUST be side by side in the order written, at most four in a row, and more MUST go on in further rows. In a cell that is too narrow a row MAY wrap earlier.

#### Scenario: More than four
- **WHEN** a node holds nine images
- **THEN** they are in rows of four, four and one, all rows starting at the same left edge

### Requirement: Links beside the thumbnails of YouTube videos
Where the map shows a link to a YouTube video, written as the bare address, as `<address>` or as `[text](address)`, the link MUST stay as it is and the thumbnail of the video MUST be added. An embed of a YouTube video (`![text](address)`) MUST be shown as a link too, with its text, or its address when it has none, so that every thumbnail of a YouTube video has its link in the text. An address in code, in a comment or escaped is not a link and MUST NOT get a thumbnail. The file MUST NOT change.

#### Scenario: A bare address
- **WHEN** the node `- https://www.youtube.com/watch?v=abcdefghijk` is shown
- **THEN** the address is a link that opens the browser, and the picture of the video with a ▶ is below it

#### Scenario: A link with a text
- **WHEN** the node `- See [the talk](https://youtu.be/abcdefghijk) first` is shown
- **THEN** the text is "See the talk first" with its link, and the thumbnail is below the text. A click on the thumbnail opens the viewer

#### Scenario: An embed
- **WHEN** the nodes `- ![](https://youtu.be/abcdefghijk)` and `- ![The talk](https://youtu.be/abcdefghijk)` are shown
- **THEN** the first shows the address and the second "The talk", each as a link with the thumbnail below it

#### Scenario: Inside code
- **WHEN** the address is written in inline code or in a code block
- **THEN** it stays text, without a thumbnail

### Requirement: Resizing a YouTube video while it plays
`Ctrl` + wheel over YouTube's player MUST resize it as before it plays, without interrupting the video, also after the player was clicked. Without `Ctrl` the clicks and the wheel MUST be the player's. Nothing MUST be laid over the player.

#### Scenario: While it plays
- **WHEN** the wheel is turned with `Ctrl` over the playing video
- **THEN** the video changes its size and plays on

#### Scenario: After a click in the player
- **WHEN** the controls of the player are clicked and the wheel is then turned with `Ctrl` over it
- **THEN** the video changes its size

### Requirement: Keys after a click in the player
After a click with the mouse in YouTube's player, the keys of the viewer (`Esc`, `←`, `→`, `Space`) MUST work as before the click.

#### Scenario: Close after a click
- **WHEN** the player is clicked and `Esc` is pressed
- **THEN** the viewer closes

### Requirement: What resizing in the modal leaves alone
On switching to previous or next, and on reopening, the size MUST return to the initial one. Resizing MUST NOT change the zoom or position of the map behind. The wheel without `Ctrl` MUST do nothing to the size.

#### Scenario: Opened again
- **WHEN** an image is resized, and the modal is closed and opened again
- **THEN** the image has the size it had when first opened
