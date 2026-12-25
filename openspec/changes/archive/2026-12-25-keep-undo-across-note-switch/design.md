## Context

The undo history lives in `EditorState` (`src/editor/state.ts`) and is emptied by every `load`. A map view loads in three situations:

1. Another note is opened in the same tab while the view stays a map: Obsidian calls `onUnloadFile` for the old note and `setViewData(data, true)` for the new one on the same view object.
2. The tab shows something that is not a map (the Markdown view, or a note that opens as Markdown) and later the note is opened as a map again: the old view is closed (`onClose`) and a new view object is created.
3. The file of the open map is changed outside: `setViewData(data, false)`.

Switching between tabs does not load anything, so the history already survives there.

## Goals / Non-Goals

**Goals:**

- In situations 1 and 2, undo and redo continue after coming back, as long as the note is unchanged.
- Never apply a history to a note it does not describe.

**Non-Goals:**

- Keeping the history across a restart of Obsidian (it would mean writing the text of notes into `data.json`, which the plugin avoids).
- Situation 3. The tree is rebuilt from text the map did not produce, so the records no longer fit.
- Changing what happens to an input in progress when another note is opened in the same tab (it is discarded, as before).

## Decisions

- **The history is handed over as one value, `KeptHistory`** (`src/editor/history.ts`): the undo and redo records plus the Markdown text the note had at that moment. `EditorState.keepHistory()` returns it (null when there is nothing to undo or redo), and `load` accepts it as `opts.history`. The editor stays the only owner of the history (spec `architecture`); the outside holds the value without looking into it.
- **The text decides whether a kept history is used.** `load` takes the history only on a reset load whose text is exactly `KeptHistory.text`. Otherwise it starts empty as before. Comparing the text is simpler and stricter than tracking modification times, and the map always saves exactly `text()`.
- **The records keep their old node numbers.** Node numbers come from one counter that only grows, so the numbers inside old records never collide with those of the freshly read tree. Undo replaces the whole tree with the recorded one, as it always did.
- **Where it is kept: `KeptHistories` in the `obsidian` layer**, owned by the plugin and reached through `ViewOwner.histories`, keyed by the path of the note. In memory only. `take` removes the entry (the view that loads the note owns the history from then on; it puts it back when it leaves). Renames move the entry and deletions drop it, like the fold and view state.
- **When it is stored:** in `onUnloadFile` before the view is cleared, and in `onClose` after the map has committed the input in progress. Both may run for one leave, in either order. Only a non-empty history is stored, so a call that comes after the map was emptied does not erase what the earlier call stored.
- **Limit: 20 notes** (the least recently left one is dropped). Each note holds up to 100 copies of its tree, so the number of notes is kept small. The value was chosen by the AI; the author has not decided it.
- **Two maps of the same note** each keep their own history while open. On leaving, the one that leaves last wins. This is rare and either history is valid for the same text.

## Risks / Trade-offs

- Memory: up to 20 notes × 100 tree copies. Text strings are shared between copies, so the cost is mostly node objects; acceptable for notes of ordinary size.
- If the note is edited elsewhere while away and then changed back to the same text, the history is used. This is correct: the records describe that text.
