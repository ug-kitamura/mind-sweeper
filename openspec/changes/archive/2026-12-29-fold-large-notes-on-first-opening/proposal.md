## Why

A note opened as a map for the first time has no folds remembered, so every node is shown. For a very large note this makes the first opening slow: the author opened a note of about 8,000 nodes in the real Obsidian (0.2.1) and waited about 4 seconds, and the fully unfolded map was then slow to pan and zoom (issue #81; the panning itself is #82). The way around today is "Collapse all" once after opening, which nobody is told about.

## What Changes

- A note with more than 1,000 nodes that is opened as a map for the first time is unfolded only down to the second level below the root; every deeper node with children is folded. A note of 1,000 nodes or fewer opens fully unfolded, as today. (The author, 2026-12-29. 1,000 was a first value; the author tried it in the real Obsidian the same day and kept it.)
- "For the first time" means "no folds are remembered for the file". So that this is true only of a note that was never opened, the folds are remembered once a note has been opened as a map, even when no node is folded. Before, an empty list was forgotten, and a map unfolded on purpose could not be told from a new one. (The author, 2026-12-29.)
- Known side effect, accepted by the author: a large note that is fully unfolded today has nothing remembered, so it opens folded once after the update, and as remembered from then on.
- When the rule folds a map, the message "This note is large, so it was opened folded to the second level." appears at the bottom right, so that hidden branches are not taken for missing ones. (Proposed by the assistant; the author tried a trial build in the real Obsidian on 2026-12-29 and accepted it.)
- When the rule folds a map, the view is fitted like any note opened for the first time, even if a view state was remembered (only possible in the side-effect case above, where the remembered position belongs to the unfolded map).
- No setting. One rule and one threshold for desktop, tablet, phone and the presentation mode. (Proposed by the assistant; the author tried a trial build in the real Obsidian on 2026-12-29 and accepted it.)

## Impact

- Spec `obsidian-integration`: "Saving the folding" modified (an empty list is kept); "First opening of a large note" added.
- Spec `messages`: "Situations that show a message" gets one more situation.
- Code: `src/domain/folds.ts` (the rule), `src/editor/state.ts` (`load` applies it when nothing is remembered), `src/ui/mind-map.ts` (fit and message), `src/obsidian/stored-data.ts` and `src/obsidian/view.ts` (remembering), `src/ui/rules/i18n.ts`.
- Tests: `test/domain.test.ts`, `test/editor.test.ts`, `test/e2e/large-notes.cjs`.
- Documents: `docs/design-notes.md`, `docs/verification.md`.
