## Context

`findMedia` decides by the extension of the address, so a YouTube address is not a medium and goes to Obsidian, which draws an `<iframe>`. The viewer knows pictures and `<video>`.

What was found out (2026-12-31, from public pages, nothing tried in the real app yet):

- The picture of a video is at `https://i.ytimg.com/vi/<id>/<name>.jpg`. `mqdefault` is 320×180 without bars; `hqdefault` is 480×360 with black bars; `maxresdefault` is 1280×720 and can be missing.
- In autumn 2025 YouTube began to refuse players whose page does not say where it is from ("Error 153"). Obsidian mended its own embeds for desktop and Android, later for iPhone and iPad; a plugin that made its own player still failed on iPhone and iPad for a time. So a player made by this plugin may work on a PC and fail on an iPhone. That can only be told on the real devices.

## Decisions

### 1. A fourth kind, `youtube`

`youtubeVideo(link)` in `domain/media.ts` returns the id and the start time, or null. It reads `https` and `http` addresses at `youtube.com` (with `www.`, `m.`, `music.`), `youtube-nocookie.com` and `youtu.be`: `watch?v=`, `/shorts/`, `/live/`, `/embed/` and the short form, with an id of 11 characters, and `t=` or `start=` (`90`, `90s`, `1m30s`). `mediaKind` asks it first. A playlist or a channel is not a video and stays as before, also in the form of an `/embed/` address (`videoseries` and `live_stream` have 11 characters like an id). The host is compared as a whole. A time after `#` is read too.

### 2. The thumbnail is one `<img>`

`mqdefault` is drawn like a picture, with the ▶ that every kind but a still picture has. Like any outside address it gets no reduced copy. When it cannot be loaded (offline, a removed video), the frame with the ▶ stays at its usual size (YouTube answers for some missing pictures with a gray one 120px wide, which counts as missing), so that it can still be clicked. The picture is always 16:9, so the frame is 128 x 72 from the start, and the layout has nothing to wait for.

### 3. The viewer plays on request, and hands over to the browser when YouTube refuses

Opening shows the picture (`maxresdefault`; when it is missing YouTube answers with a picture 120px wide, and `mqdefault` is used) and the ▶, as for a video. The ▶, a click on the picture and `Space` put YouTube's player in its place (`https://www.youtube-nocookie.com/embed/<id>`, with the start time, playing). Switching, and closing, remove it.

The player is an `<iframe>` that may play by itself, go full screen, and tells YouTube only the origin of the page (`referrerpolicy="strict-origin-when-cross-origin"`, what "Error 153" asks for). Once it is pressed, keys go to YouTube's page, so `Esc` and the arrows need the focus back: the buttons of the viewer give it back, as they do today.

When the player cannot play (a video whose owner forbids embedding, "Error 153" on a device, a removed video), the browser opens by itself and nothing is added to the screen (the author, 2026-12-31: as simple as possible, no button). A first version had a button "Open in the browser" beside the name; the author saw both side by side and it was taken out.

- YouTube's player reports errors to the page that holds it (`onError` of its IFrame API: 100, 101, 150, 153 and so on). Its script is not loaded for this (code from the network has no place in a plugin); the messages it exchanges with the player are few: with `enablejsapi=1` and `origin` in the address, the page posts `{"event":"listening"}` and a command that asks for `onError` to the player, and is posted `{"event":"onError","info":<number>}`. The player hears nothing before it is ready, and an error can come early, so the page asks from the start, every 250 ms until the first message comes (at most 15 seconds). What was asked before the player was ready may be lost, so it is asked once more at the first message and once more at the first `onReady`. Only messages from the player's own window and from YouTube's origin are read, and nothing is taken from them but that it is an error. Any error counts.
- The form of these messages is not documented apart from the script. If YouTube changes it, or a device does not deliver them, nothing opens by itself and YouTube's own message stays, which usually has a link to the video at YouTube.
- A window opened without a press may be blocked on some devices. So the viewer goes back to the picture, and the video is remembered as refused while the map is open: the next ▶ opens the browser within the press itself.
- The address opened is the one written in the note, with `window.open(address, "_blank", "noopener")` of the window that holds the viewer (also a pop-out window). A click on a link element that is not on the page was not chosen: such a click passes no handler of the page, so it could only do what `window.open` does, in a more roundabout way. How each device treats a window opened without a press is for the real devices to show.

Not chosen: opening the browser at once on a click (sure to work, but every other thumbnail opens the viewer, and previous and next go through it); leaving the player in the node as today.

In the viewer the video is a box of 16:9, as large as fits and at most 1280 x 720, which holds the picture and then the player. So the size (also one set with `Ctrl` and the wheel) stays the same when the player comes. On a screen as narrow as a phone held upright (at most 600px, upright) the margins for the buttons at the sides would leave 246 x 138 of 390px, too small for the player; there it takes the width but 8px on each side, and previous and next go to the bottom, above the name (which is cut when it is long: the text of an embed can be a sentence). That is a matter of CSS, not of the kind of device; pictures and video files stay as they are.

### 4. The name

The text of the embed, or "YouTube" when there is none. The title of the video is not looked up: that would be a request of another sort, for each video.

### 5. Only embeds (the author, 2026-12-31)

A pasted address and `[text](address)` stay links, also when they lead to a picture, a video or YouTube. Otherwise opening a map would contact every site that is written in it with such an address. The `!` is the mark for "show it here", as in Obsidian.

### 6. Exports

Whether YouTube's picture server lets a page read its pictures was not found out. If not, the library that makes the export gives up, and the second try leaves out every thumbnail: one YouTube embed would take all pictures out of an export. So a picture that cannot be read is left out alone. To put them into the picture, an export loads the pictures shown at outside addresses again, as it did before this change.

## Risks / Trade-offs

- The player on iPhone and iPad may answer "Error 153" → the browser opens by itself; whether the message arrives and the window opens is checked on the real devices before the release.
- One more site is contacted by a map that embeds a video → today Obsidian loads the whole player there, so it is less than before; the README says it.
