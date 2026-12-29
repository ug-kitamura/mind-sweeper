# Design

## Decisions

1. **The row `keyPanned` of `STOPS` gets `centerKeep`.** The viewport stops automatic motions only through this table (`architecture`, "Automatic view motions are stopped through one table"), and `Viewport.panBy` already goes through `keyPanned`, so no part changes. The row now stops the same two motions the user's other ways of moving the view stop (`wheelTurned` and `pinched` also stop the glide; an arrow key leaves the glide to the first frame of its pan, `panTakesOver`, as before).
2. **Only a key that scrolls the view ends it.** An arrow key that moves the selection already ended it: the kept node is no longer the selected one (`centerKeepEnded`).
3. **The interaction test makes another node taller by hand** within the 1.5 seconds, instead of waiting for a real thumbnail: when a thumbnail loads is not in the test's hands, and the layout that follows is the same one (the observer of node sizes).

## Not changed

- The 1.5 seconds (`CENTER_KEEP_MS`) and everything else that ends keeping the node centered.
- Centering while the on-screen keyboard is up (the other finding of `restructure-5-camera`) stays in `docs/backlog.md`.
