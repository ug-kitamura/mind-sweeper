## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Addresses that are not embeds stay links
An address written without the `!`, pasted as it is or as a link `[text](address)`, MUST stay a link. It MUST NOT get a thumbnail when it leads to an image or a video file, or to a YouTube page that is not a video.

#### Scenario: A pasted address
- **WHEN** the nodes `https://example.com/photo.jpg` and `[photo](https://example.com/photo.jpg)` are shown
- **THEN** each is a link, with no thumbnail, and nothing is requested from that site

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

### Requirement: Thumbnails of YouTube videos
Beside the embeds whose path has the extension of an image, a gif or a video, an embed (`![text](address)`) whose address is a YouTube video (`youtube.com/watch?v=…`, `/shorts/…`, `/live/…`, `/embed/…`, `youtu.be/…`) MUST be shown as a thumbnail with a ▶ over it, wherever embeds of images and videos are read, and no player may appear in the node. A YouTube address that is not a video (a channel, a playlist) MUST be shown as before.

#### Scenario: Embed of a YouTube video
- **WHEN** the node `- Talk ![](https://www.youtube.com/watch?v=abcdefghijk)` is shown
- **THEN** the text is "Talk" and the address as a link, the picture of the video is below it as a thumbnail with a ▶, and there is no player in the node
