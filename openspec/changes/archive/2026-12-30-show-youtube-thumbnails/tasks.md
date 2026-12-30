## 0. Before the implementation

- [x] 0.1 The author's answer on pasted addresses: embeds only
- [x] 0.2 #114 is on `main`; this branch starts from it

## 1. Tests first

- [x] 1.1 `test/markdown.test.ts`: `youtubeVideo` (every form, start times, ids of a wrong length, playlists, channels, look-alike hosts such as `youtube.com.example.org`) and `findMedia`
- [x] 1.2 `test/e2e/media.cjs`, with the network answered by the test: thumbnail and ▶, no player in the node; no request to the player before ▶; ▶, click and `Space`; the start time; switching and closing remove the player; the picture missing (thumbnail and `maxresdefault`); inside a table and a quote; during a presentation

## 2. Change

- [x] 2.1 `src/domain/media.ts`: `youtubeVideo`, the kind `youtube`
- [x] 2.2 `src/ui/parts/node-media.ts`: the thumbnail
- [x] 2.3 `src/ui/widgets/viewer.ts`: picture and player; `styles.css`
- [x] 2.4 `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md` (the player on a PC, an iPhone and an iPad)
- [x] 2.5 Lint, build, structure, versions, privacy, unit and interaction tests pass

## 3. After the first review

- [x] 3.1 The viewer on a narrow screen: a YouTube video takes nearly the whole width, with previous and next below it (interaction test on the phone; other media unchanged)
- [x] 3.2 A thumbnail whose picture YouTube does not have (it answers with a gray one, 120px wide) shows the empty frame, as `largePicture` does it
- [x] 3.3 (The keyboard focus of the button "Open in the browser", which section 4 took out)
- [x] 3.4 The test browser can reach no outside host at all (`--host-resolver-rules`), so that a test never contacts YouTube

## 4. The browser by itself instead of a button (the author, 2026-12-31)

- [x] 4.1 `test/e2e/media.cjs`, with a stand-in player that answers `listening` with an error: the browser is asked once for the address in the note, the picture and ▶ are back, the next ▶ opens the browser without a player; no answer, or another message, opens nothing; a message from another window or origin is ignored; closed or switched before the answer opens nothing; no button in the viewer
- [x] 4.2 `viewer.ts`, `youtube.ts`: the messages, the refused videos; the button, its wording and its styles are taken out
- [x] 4.3 READMEs, `docs/design-notes.md`, `docs/verification.md`
- [x] 4.4 After the second review: the page asks for errors once more at the first message of the player and at `onReady` (a player that was not ready may have passed over the first request); a key held down on a refused video opens the browser once

## 5. Finish

- [x] 5.1 Review (at most three rounds)
- [x] 5.2 Archive
