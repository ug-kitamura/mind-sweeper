## Context

`commit` in `editor/state.ts` counts kind changes by comparing the snapshot before the command with the tree after rereading, by id. `paste` adds `freshCopy` of the remembered nodes (`lastCopy`), so their ids exist only in the tree after.

## Decisions

- `paste` records, for every pasted node (the copies and their descendants), the kind of the source node, keyed by the id of the copy. It is filled inside the mutation, after `pasteNodes` returns the added nodes, by walking each source and its copy together (same shape).
- `mutate` and `commit` take this map and pass it to `kindChanges`, which treats it as extra entries of "the kind before". Everything else (the count per way of changing, the wording in `ui/notices.ts`) is unchanged, so paste and move give the same notice.
- Only pastes of what was copied or cut in a map (`lastCopy` matches the clipboard text) are recorded. For text from another app (`parseClipboard`), nothing is recorded: plain lines pasted into a list always become bullets, and a notice each time would be excessive.
- A cut is "copy, then remove", and the paste is a separate command, so the notice appears at the paste, not at the cut.

## Risks

- The ids of the copies must survive rereading (`settle` carries ids over with `reconcile`); the same assumption the move notice already relies on.
