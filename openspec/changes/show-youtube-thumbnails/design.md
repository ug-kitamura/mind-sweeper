## Context

`findMedia` decides by the extension of the address, so a YouTube address is not a medium and goes to Obsidian, which draws an `<iframe>`. The viewer knows pictures and `<video>`.

What was found out (2026-12-31, from public pages, nothing tried in the real app yet):

- The picture of a video is at `https://i.ytimg.com/vi/<id>/<name>.jpg`. `mqdefault` is 320×180 without bars; `hqdefault` is 480×360 with black bars; `maxresdefault` is 1280×720 and can be missing.
- In autumn 2025 YouTube began to refuse players whose page does not say where it is from ("Error 153"). Obsidian mended its own embeds for desktop and Android, later for iPhone and iPad; a plugin that made its own player still failed on iPhone and iPad for a time. So a player made by this plugin may work on a PC and fail on an iPhone. That can only be told on the real devices.

## Decisions

### 1. A fourth kind, `youtube`

`youtubeVideo(link)` in `domain/media.ts` returns the id and the start time, or null. It reads `https` and `http` addresses at `youtube.com` (with `www.`, `m.`, `music.`), `youtube-nocookie.com` and `youtu.be`: `watch?v=`, `/shorts/`, `/live/`, `/embed/` and the short form, with an id of 11 characters, and `t=` or `start=` (`90`, `90s`, `1m30s`). `mediaKind` asks it first. A playlist or a channel is not a video and stays as before.

### 2. The thumbnail is one `<img>`

`mqdefault` is drawn like a picture, with the ▶ that every kind but a still picture has. Like any outside address it gets no reduced copy. When it cannot be loaded (offline, a removed video), the frame with the ▶ stays at its usual size, so that it can still be clicked.

### 3. The viewer plays on request, and can always hand over to the browser

Opening shows the picture (`maxresdefault`; when it is missing YouTube answers with a picture 120px wide, and `mqdefault` is used) and the ▶, as for a video. The ▶, a click on the picture and `Space` put YouTube's player in its place (`https://www.youtube-nocookie.com/embed/<id>`, with the start time, playing). Switching, and closing, remove it. A button "Open in the browser" stands beside the name from the start: with "Error 153", or a video whose owner forbids embedding, the plugin cannot see that the player failed (it is another site's page).

The button is an ordinary link (`<a target="_blank" rel="noopener">`) to the address as written, which Obsidian opens in the default browser on every device, as it does for links in a note. The player is an `<iframe>` that may play by itself, go full screen, and tells YouTube only the origin of the page (`referrerpolicy="strict-origin-when-cross-origin"`, what "Error 153" asks for). Once it is pressed, keys go to YouTube's page, so `Esc` and the arrows need the focus back: the buttons of the viewer give it back, as they do today.

Not chosen: opening the browser at once on a click (sure to work, but every other thumbnail opens the viewer, and previous and next go through it); leaving the player in the node as today.

### 4. The name

The text of the embed, or "YouTube" when there is none. The title of the video is not looked up: that would be a request of another sort, for each video.

### 5. Only embeds (the author, 2026-12-31)

A pasted address and `[text](address)` stay links, also when they lead to a picture, a video or YouTube. Otherwise opening a map would contact every site that is written in it with such an address. The `!` is the mark for "show it here", as in Obsidian.

## Risks / Trade-offs

- The player on iPhone and iPad may answer "Error 153" → the button to the browser; checked on the real devices before the release.
- One more site is contacted by a map that embeds a video → today Obsidian loads the whole player there, so it is less than before; the README says it.
