## ADDED Requirements

### Requirement: Thumbnails of YouTube videos
An embed (`![text](address)`) whose address is a YouTube video (`youtube.com/watch?v=…`, `/shorts/…`, `/live/…`, `/embed/…`, `youtu.be/…`) MUST be shown as a thumbnail with a ▶ over it, wherever embeds of images and videos are read, and no player may appear in the node. When the picture cannot be loaded, the thumbnail MUST still appear with its ▶ and MUST open the viewer. A YouTube address that is not a video (a channel, a playlist) MUST be shown as before.

#### Scenario: Embed of a YouTube video
- **WHEN** the node `- Talk ![](https://www.youtube.com/watch?v=abcdefghijk)` is shown
- **THEN** the text is "Talk", the picture of the video follows it as a thumbnail with a ▶, and there is no player in the node

#### Scenario: Offline
- **WHEN** the same node is shown without a network
- **THEN** a frame of the size of a thumbnail with a ▶ is there, and a click on it opens the viewer

### Requirement: Addresses that are not embeds stay links
An address written without the `!`, pasted as it is or as a link `[text](address)`, MUST stay a link without a thumbnail, whether it leads to YouTube, an image or a video.

#### Scenario: A pasted address
- **WHEN** the nodes `https://www.youtube.com/watch?v=abcdefghijk` and `https://example.com/photo.jpg` are shown
- **THEN** each is a link, with no thumbnail, and nothing is requested from those sites

### Requirement: YouTube videos in the viewer
In the viewer a YouTube video MUST first be shown as its picture with a ▶ at the center. Only pressing the ▶ or the picture, or `Space`, MUST load YouTube's player and play the video, from the start time in the address if it has one. Switching to another item and closing MUST remove the player. A button that opens the video in the browser MUST be shown for as long as the video is shown. The name shown MUST be the text of the embed, or "YouTube" when it has none.

#### Scenario: Open and play
- **WHEN** the thumbnail of a YouTube video is clicked, and then the ▶ in the viewer
- **THEN** the viewer first shows the large picture, and after the second click the video plays in the viewer

#### Scenario: Open in the browser
- **WHEN** the button "Open in the browser" is pressed
- **THEN** the address written in the note opens in the default browser

#### Scenario: Switch away while it plays
- **WHEN** the next button is pressed while the video plays
- **THEN** the next image or video is shown and the sound of the YouTube video stops
