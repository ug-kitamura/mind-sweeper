## ADDED Requirements

### Requirement: Thumbnails of YouTube videos
Beside the embeds whose path has the extension of an image, a gif or a video, an embed (`![text](address)`) whose address is a YouTube video (`youtube.com/watch?v=…`, `/shorts/…`, `/live/…`, `/embed/…`, `youtu.be/…`) MUST be shown as a thumbnail with a ▶ over it, wherever embeds of images and videos are read, and no player may appear in the node. A YouTube address that is not a video (a channel, a playlist) MUST be shown as before.

#### Scenario: Embed of a YouTube video
- **WHEN** the node `- Talk ![](https://www.youtube.com/watch?v=abcdefghijk)` is shown
- **THEN** the text is "Talk", the picture of the video follows it as a thumbnail with a ▶, and there is no player in the node

### Requirement: A YouTube thumbnail without its picture
When the picture of a YouTube video cannot be loaded, or YouTube has none, the thumbnail MUST still appear, at its usual size and with its ▶, and MUST open the viewer.

#### Scenario: Offline
- **WHEN** the same node is shown without a network
- **THEN** a frame of the size of a thumbnail with a ▶ is there, and a click on it opens the viewer

### Requirement: Addresses that are not embeds stay links
An address written without the `!`, pasted as it is or as a link `[text](address)`, MUST stay a link without a thumbnail, whether it leads to YouTube, an image or a video.

#### Scenario: A pasted address
- **WHEN** the nodes `https://www.youtube.com/watch?v=abcdefghijk` and `https://example.com/photo.jpg` are shown
- **THEN** each is a link, with no thumbnail, and nothing is requested from those sites

### Requirement: YouTube videos in the viewer
In the viewer a YouTube video MUST first be shown as its picture with a ▶ at the center. Only pressing the ▶ or the picture, or `Space`, MUST load YouTube's player and play the video, from the start time in the address if it has one. Unlike for a video file, `Space` MUST NOT pause it (the player has its own controls). Switching to another item and closing MUST remove the player.

#### Scenario: Open and play
- **WHEN** the thumbnail of a YouTube video is clicked, and then the ▶ in the viewer
- **THEN** the viewer first shows the large picture, and after the second click the video plays in the viewer

#### Scenario: Switch away while it plays
- **WHEN** the next button is pressed while the video plays
- **THEN** the next image or video is shown and the sound of the YouTube video stops

### Requirement: Name of a YouTube video
In place of a file name, the viewer MUST show the text of the embed, or "YouTube" when it has none. The viewer MUST show nothing for a YouTube video that it does not show for other videos.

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
