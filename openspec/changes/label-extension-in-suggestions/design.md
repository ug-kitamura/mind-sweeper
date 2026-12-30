# Design

## Decisions

- **The same look as the file explorer.** The label reads the theme variables Obsidian uses there (`--nav-tag-size`, `--nav-tag-weight`, `--nav-tag-color`), with fallbacks, so a theme that changes the explorer changes the list too. No background and no border.
- **At the right end of the row, and never cut or wrapped.** The name and the folder share the space that is left and wrap in it. The labels of all rows line up, so the eye can run down them. With a long name the label stays on the first line, where the row starts.
- **The extension is taken out of the name**, as in the explorer. Showing both would say the same thing twice and make long names longer.
- **Only the look changes.** `targetName` in `src/domain/link-targets.ts` (what is compared) keeps the extension, so `png` still narrows the list.
- **The folder stays next to the name**, in the faint color it already had. It and the label are far enough apart (the label is smaller, in capitals and at the end) not to be read as one.
- A file without an extension has no label.
