## Context

The screen keeps one element per node, looked up by the node number (`Stage.views`). A layout animates an element from where it was to where it goes; an element created anew simply appears.

Loading a note parses the text into a tree with new node numbers. The records of a kept history hold trees with the node numbers from before leaving. Undo replaces the whole tree with a recorded one, so after coming back every node number on screen changed at the first undo: all elements were removed and created again (the blink), and nothing had an old position to animate from (the jump). From the second undo on the numbers matched again, so only the first one looked wrong.

## Goals / Non-Goals

**Goals:**

- The first undo or redo after coming back is indistinguishable from one done without leaving.

**Non-Goals:**

- Animating the opening of the note itself (it is shown at once, as before).
- Any change to when a kept history is used or dropped.

## Decisions

- **The kept history also holds the tree it was taken with** (`KeptHistory.root`, a copy). When `load` uses the history (reset load, exactly the same text), the freshly parsed tree gets the node numbers of that tree, pair by pair in the same position. The text is identical, so both trees come from parsing the same Markdown and have the same shape; `sameTree` is checked first, and if it ever fails the numbers are left as they are (undo then still works, only without the animation).
- **Only the numbers are carried over, not the folds.** On a reset load the folds come from the plugin data as before (`applyFolds`), so `adoptIds` (which also copies folds) is not used; a small `adoptNumbers` in `domain/tree.ts` does it.
- **Alternative not chosen: rewriting the numbers inside the records to match the new tree.** It would need a mapping for nodes that exist only in the records, and it touches up to 100 trees per load instead of one.
- **Alternative not chosen: using the kept tree itself instead of parsing.** Parsing stays the single way a tree comes into being from a file, so the original lines (`raw`) and the indent are always those of the text just read.

## Risks / Trade-offs

- A kept history is larger by one tree copy (100 are already held).
