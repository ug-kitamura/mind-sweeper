# Design

## 1. Why a selected node showed no color

The color of a drop target is a `background-image`. The rule for a selected node while the map does not have the focus (`.mind-sweeper-root:not(:focus-within) .is-selected.is-selected`) is written with the shorthand `background`, which also sets `background-image` to none, and it is the heavier rule. A drag from the file list always meets it, because the focus is in the file list. A drag of a node does not, because pressing the node focuses the map.

The rules for selected nodes set `background-color` only. Raising the weight of the drop rules instead was not taken: the next rule for selected nodes could hide them again.

## 2. The left half

`FileDrop` never looked at the half: everything was "last child", which was the rule of the spec. It now asks the same rules as a dragged node (`pointerZone`, `dropTarget` in `ui/rules/carry.ts`), so that the two cannot drift apart. The one difference is the root: a dragged node cannot go on its left half, but a file dropped there became a child until now, and taking that away would help nobody.

The nodes are added by the same command as a paste, which gets the zone (`Editor.paste`, `ops.pasteNodes`). Several files dropped on the left half keep their order. The kind is that of the node dropped on, the rule of a sibling added with a key (`kindForSibling`). At first it was the rule of a move and a paste, which keeps text as text wherever that can be written; seen in the real app, a file dropped between two bullets under the root became a line of text without a dot and cut the list in two. A node that is moved had a kind before, which is worth keeping; a file has none.

A drop where there is no node still goes to the end of the children of the selected node.

## 3. The "not allowed" pointer

Found by the author with a trial build (2026-12-31): the pointer showed "not allowed" for a moment. The browser asks twice: `dragenter` when the drag comes onto an element, then `dragover`. An element that does not accept the first counts as one that takes nothing until the next `dragover`. The map accepted only `dragover`, so the sign flashed on the way in and at every border between the elements of the map (the text, the dot and the frame of a node are elements of their own). The map now accepts `dragenter` by the same rule. It does not choose the place there: Obsidian moves its label on `dragover` only, and one follows at once.

## 4. Mobile

Read in the released code of Obsidian 1.16.2 (`obsidian-1.16.2.asar`): the mobile app drags from the file list with the system's own drag and drop, the same events and the same `app.dragManager.draggable` as on desktop.

- The items of the file list are `draggable`; a long press starts `dragstart`.
- A window-level `dragover` listener accepts the drop on mobile and sets a drop effect that iOS takes, so the map must not stop the propagation of `dragover` (it does not).
- On a phone the sidebar covers the note. While a file is held over the dimmed part beside it for half a second, Obsidian closes the sidebar and the drag goes on over the note.
- Obsidian draws a label (`dragManager.ghostEl`) centered above the finger, its lower edge 20px above it.

So the map only has to stop refusing. The entry `acceptsDrops` of the device table becomes `"all"` or `"vault"`. Files from outside Obsidian stay refused on mobile: that refusal is what keeps a picture or a link lifted by the system from coming back as a file, and the author asked for the file list.

**What chooses the place.** For a node carried by a finger the author decided (2026-12-27) that the label chooses, because the finger hides what is under it. The same holds here, with Obsidian's label: `POINTERS.touch.dropBy` and `labelHit` are used as they are.

- The map's listener runs before Obsidian moves the label, so the frame read during an event is that of the event before. It is moved by the distance the finger has gone since. This needs no knowledge of how far from the finger Obsidian draws its label (which is not public and may change).
- When the label cannot be read, the point under the finger chooses, as on desktop. So it does for the very first event over the map, which has no event before it.
- The label is opaque and would hide the color of the node under it. While it is over the map it gets a class of ours (`mind-sweeper-file-label`), which makes it see-through like the label of a carried node. The label is made for one drag and thrown away after it, so nothing is left behind.

Not taken: scrolling the view while the finger is at an edge, as for a carried node. Whether the drag works on the real devices comes first.
