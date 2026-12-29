# Design

## Decisions

- **A third value of the existing setting, not a new setting.** The author asked for "the second choice of the export location". `exportTo` becomes `note` / `out` / `ask`, listed in that order.
- **The folder name `out` is fixed.** It is the name the author gave. A setting for the name would be a second setting for one request; "Ask every time" already covers any other place.
- **The folder is created with the first export**, not when the setting is chosen, so that choosing the setting leaves no empty folders behind.
- **The default stays the note's folder.** The plugin is published, and an update must not move where today's users' exports go.
- **"Ask every time" is unchanged**: the dialog opens at the note's folder, and where no dialog is available the file goes to the note's folder. The `out` folder is only used when it is the chosen value.
- **The rule is `exportFolder` in `domain/names.ts`** (the note's folder + the value → the folder), with the list of values `EXPORT_TARGETS`, so that the settings tab and the loading of `data.json` check a stored value against one list. `ExportTarget` moves there from `stored-data.ts`.
- An unknown value in `data.json` goes back to `note` on loading (it was left as it was before, and then behaved like `note`).

## Relation to issue 85 (pull request 86, not merged yet)

That change adds a similar choice, "The assets folder beside the note", for imported images and videos, and the same test tools (`createFolder` and `log.folders` in the harness). The two are separate settings with separate rules; the lines added to the harness and the mock here are the same as there so that the two merge without a conflict.
