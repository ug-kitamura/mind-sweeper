# Proposal

## Why

After a jump from the search, or from previous / next in the viewer of images and videos, the target node is kept at the center of the screen for 1.5 seconds, so that thumbnails that load later do not push it away. A drag of the background, the wheel and a pinch end this, but an arrow key that scrolls the view (the selected node has no node to go to in that direction) does not. If a node changes size within those 1.5 seconds, the view goes back to the centered node and the scroll the user just made is undone (issue 66; found while the camera was taken apart, `restructure-5-camera`).

## What Changes

- An arrow key that scrolls the view ends keeping the node centered, as a drag, the wheel and a pinch do. The view stays where the key put it.
- The spec `search` gets a requirement that says how long the target stays centered and what ends it (until now only `media` said that the node stays centered, and no spec said what ends it).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `search`: adds the requirement "The target stays centered until the user moves the view" (it covers the viewer of `media` too).

## Impact

- `src/ui/rules/camera.ts` (the row `keyPanned` of `STOPS`), `test/camera.test.ts`, `test/e2e/search.cjs`, `docs/design-notes.md`, `docs/backlog.md`. No change to wording, the README or the help.
