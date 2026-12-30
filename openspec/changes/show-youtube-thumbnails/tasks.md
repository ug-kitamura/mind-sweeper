## 0. Before the implementation

- [ ] 0.1 The author's answer on pasted addresses; correct the proposal, design and spec deltas to it
- [ ] 0.2 #114 is on `main`; this branch starts from it

## 1. Tests first

- [ ] 1.1 `test/markdown.test.ts`: `youtubeVideo` (every form, start times, ids of a wrong length, playlists, channels, look-alike hosts such as `youtube.com.example.org`) and `findMedia`
- [ ] 1.2 `test/e2e/media.cjs`, with the network answered by the test: thumbnail and ▶, no player in the node; no request to the player before ▶; ▶, click and `Space`; the start time; switching and closing remove the player; the button to the browser; the picture missing (thumbnail and `maxresdefault`); inside a table and a quote; during a presentation

## 2. Change

- [ ] 2.1 `src/domain/media.ts`: `youtubeVideo`, the kind `youtube`
- [ ] 2.2 `src/ui/parts/node-media.ts`: the thumbnail
- [ ] 2.3 `src/ui/widgets/viewer.ts`: picture, player, button; `i18n.ts` (en, ja); `styles.css`
- [ ] 2.4 `README.md`, `README.ja.md`, `docs/design-notes.md`, `docs/verification.md` (the player on a PC, an iPhone and an iPad)
- [ ] 2.5 Lint, build, structure, versions, privacy, unit and interaction tests pass

## 3. Finish

- [ ] 3.1 Review (at most three rounds)
- [ ] 3.2 Archive
