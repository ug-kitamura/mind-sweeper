## Why

The interaction step "Images and videos: a thumbnail shown before is drawn again at once from its reduced copy, at its final size" sometimes timed out waiting for the four reduced copies, and `test/compare-builds.cjs` sometimes showed a video thumbnail as the video itself on one side and as its copy on the other (issue #68).

Reproduced (2026-12-28, the test browser, the note of the media steps loaded 150 and 400 times after dropping the copies): in 2 of 150 and 2 of 400 loads the copy of the video was never made. The three copies of the images and the gif were always made. The video reported that its first frame had loaded (`loadeddata`, `readyState` 4, not seeking), and `createImageBitmap` on it still failed with `InvalidStateError: The image source is not usable`. Asked again in the next task (0 to 2 ms later) it succeeded, every time.

So it is a defect of the plugin, not only of the test: nothing asks again, and the copy of that video is missing until the thumbnail happens to be made anew (the next unfold loads the video the slow way once more, and makes the copy then). The requirement "Thumbnails shown again" says a copy MUST be kept once a thumbnail has been shown. The harm in the real app is small (one late video thumbnail, now and then), but the tests cannot rely on the copy.

## What Changes

- When the first frame of a video cannot be read at the moment the video reports it has loaded, the plugin asks again a few times, a little later each time, and keeps the copy as soon as the frame can be read. After the last try it gives up as before (the thumbnail is loaded the usual way next time).
- The media steps of the interaction tests wait until the copies of all the thumbnails of the note are kept before they go on, so that what a step ends with no longer depends on when the copy of the video arrives. A new check makes the first reading of the video's frame fail on purpose and sees that the copy is kept all the same.

## Impact

- Spec `media`: a new requirement, "The copy of a video is made even when its first frame is late".
- Code: `ui/parts/node-media.ts`.
- Tests: `test/e2e/media.cjs`.
- Documents: `docs/design-notes.md`, `docs/backlog.md` (the two entries on this wait are removed). The README does not change.
