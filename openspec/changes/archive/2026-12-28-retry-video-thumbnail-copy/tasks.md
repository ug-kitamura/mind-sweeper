## 1. Code

- [x] 1.1 `ui/parts/node-media.ts`: ask for the first frame of a video again after a failure (0, 50, 200, 1000 ms), keeping the address in `making` meanwhile

## 2. Tests

- [x] 2.1 `test/e2e/media.cjs`: `loadMedia` waits for the copies of the note's vault files
- [x] 2.2 `test/e2e/media.cjs`: a check that makes the first reading of the video's frame fail and sees the copy kept
- [x] 2.3 Run the media steps many times, and the loop that reproduced the failure, and see no miss

## 3. Documents and checks

- [x] 3.1 `docs/design-notes.md` (why the retry), `docs/backlog.md` (the entries on timing)
- [x] 3.2 Lint, build, structure, unit tests, interaction tests
- [x] 3.3 Archive
