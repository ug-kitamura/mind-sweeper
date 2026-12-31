# Design

## Decisions

- **Two rows in the key table, on the command that exists.** `F5` starts `fit`, the command behind the button, once in the context `map` and once in `present`. So key and button cannot differ, also while the spinner shows after "Expand all".
- **Not in the context `always`.** The author asked for it "while working on the map". While a node is edited or the search bar has the focus, the key is left alone, as `F2` and the others are.
- **A multiple selection stays.** Other keys of the map reduce it to one node. The button does not, and the key must do the same as the button.
- **Priority over Obsidian.** The registration is generated from the table, so on the map `F5` comes before a hotkey the user has given to `F5`. Elsewhere, and while editing, that hotkey works as before.
- **Only `F5` alone.** With `Ctrl`, `Shift` or `Alt` it is not taken.
- **The wording in the table of keyboard shortcuts is the name of the button** ("Fit to view"), not a second wording for the same thing.

## Risks

- On the author's computer `Ctrl+L` arrives as `F5` (`docs/design-notes.md`). There, `Ctrl+L` now fits the view. It never toggled the checkbox on that computer, so nothing is lost. The author has been told.
