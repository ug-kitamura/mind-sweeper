## Context

`NodeMedia.keepCopy` (`src/ui/parts/node-media.ts`) makes the reduced copy with `createImageBitmap`. For a video the source is the `<video>` element, asked on `loadeddata` (after `seeked` when the element is still seeking). Any failure is swallowed and nothing is kept.

What was measured in the test browser (Chromium, 2026-12-28), with the copies dropped and the note loaded again in a loop:

| | loads | video copy missing |
| --- | --- | --- |
| waiting up to 0.3 s before looking | 150 | 2 |
| looking at once | 400 | 2 |

In all four, the log was the same: `loadeddata` with `readyState` 4, `seeking` false, `currentTime` 0.1; then `InvalidStateError: Failed to execute 'createImageBitmap' on 'Window': The image source is not usable`. Tried again from the same handler:

| when | result |
| --- | --- |
| in a microtask (same task) | failed |
| `setTimeout(0)` (0 to 1 ms later) | succeeded |
| the next animation frame (2 to 7 ms later) | succeeded |
| 20, 50, 100, 300, 1000 ms later | succeeded |
| `requestVideoFrameCallback` | never called |

So the frame exists for the element but is not yet available to `createImageBitmap` within the task that delivers `loadeddata`; one task later it is.

## Decisions

- **Ask again with timers, a few times.** After a failure on a video, wait and ask again: after 0, 50, 200 and 1000 ms (five tries in all, about 1.25 seconds). The first retry is the one that succeeded in every measurement; the later ones are room for a slower machine. `requestVideoFrameCallback` is not used: it was never called for a paused video whose frame was already there. Waiting one task before the first try instead of retrying was not chosen: it would rest on the one timing that was measured, and a retry also covers a frame that is late for another reason.
- **Only videos are asked again.** A copy of an image is made from the bytes of the file; when that fails (an SVG, an unreadable file), asking again gives the same answer.
- **The address stays in `making` while the tries go on**, so a second thumbnail of the same video does not start a second series, and the tests can tell that work is still going on.
- **Stop when the map is closed** (`stage.destroyed`), as the existing code does after the copy is made.
- **Tests wait for the copies, not for a time.** `loadMedia` in `test/e2e/media.cjs` waits until every file of the note that is in the vault has its copy (the outside address never gets one). Every later drawing in those steps is then from the copies, on every run and on both sides of `test/compare-builds.cjs`.
- **The failure is made on purpose in one check**: `createImageBitmap` of the test page is replaced so that its first call for a video rejects with `InvalidStateError`, and the step sees that the copy is kept. Without it, the retry would be exercised in about one run in a hundred.

## Risks

- The older side of `test/compare-builds.cjs` (a version before this change) can still miss the copy; the wait in `loadMedia` then times out on that side instead of showing a difference. That ends when the compared version contains this change.
- Whether the real Obsidian (Electron) shows the same failure was not looked at; the retry costs nothing when the first try succeeds.
