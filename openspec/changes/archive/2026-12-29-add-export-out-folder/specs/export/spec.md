## MODIFIED Requirements

### Requirement: Location and name
The file name MUST be "note name" for the whole map and "note name - node text" for a branch, with the extension (`.png`, `.pdf`). From the node text, icons and formatting marks MUST be removed, characters that cannot be used in file names MUST become `_`, and long text MUST be cut at 40 characters. The location MUST be decided by the setting "Export location", whose choices are, in this order, "Same folder as the note", "The out folder beside the note" and "Ask every time". The default is "Same folder as the note": no save dialog MUST be shown and the file MUST be saved in the same folder as the note. With "The out folder beside the note", no save dialog MUST be shown and the file MUST be saved in the folder `out` inside the note's folder; that folder MUST be created when it does not exist. If a file with the same name exists in the folder saved to, it MUST NOT be overwritten and a number MUST be added. When the setting is "Ask every time" and the environment can show a save dialog (desktop), a dialog with that name filled in MUST open at the folder of the note, and the file MUST be saved at the chosen place. When it is cancelled, nothing MUST happen. Even with "Ask every time", in an environment that cannot show the dialog, the file MUST be saved in the same folder as the note. The plugin MUST report the place when saved and the failure when it failed.

#### Scenario: Name of a branch
- **WHEN** the branch of the heading "Operations" of the note "Review memo" is exported as PNG
- **THEN** the name is `Review memo - Operations.png`

#### Scenario: Name of the whole map
- **WHEN** the whole note "Review memo" is exported as PDF
- **THEN** the name is `Review memo.pdf`

#### Scenario: The default is the same folder as the note
- **WHEN** with the settings unchanged, on desktop, the branch of the heading "Operations" of the note "Review memo" in the folder `Memos` is exported as PNG
- **THEN** no save dialog appears, `Memos/Review memo - Operations.png` is created and that place is reported

#### Scenario: A number for the same name
- **WHEN** the same branch is exported twice
- **THEN** `Review memo - Operations.png` and `Review memo - Operations 1.png` are created in the same folder as the note, and both are reported

#### Scenario: The out folder beside the note
- **WHEN** the setting is "The out folder beside the note", the folder `Memos` has no folder `out`, and the branch of the heading "Operations" of the note "Review memo" in `Memos` is exported as PNG
- **THEN** no save dialog appears, the folder `Memos/out` is created, `Memos/out/Review memo - Operations.png` is created in it and that place is reported

#### Scenario: A number for the same name in the out folder
- **WHEN** the setting is "The out folder beside the note" and the same branch is exported twice
- **THEN** `Review memo - Operations.png` and `Review memo - Operations 1.png` are created in the folder `out`, which is created only once

#### Scenario: Ask every time
- **WHEN** the setting is "Ask every time" and a branch is exported on desktop
- **THEN** a save dialog with the name filled in opens at the folder of the note, and the file is saved at the chosen place

#### Scenario: Cancel
- **WHEN** the setting is "Ask every time" and the save dialog is cancelled
- **THEN** no file is created and no saved or failed message appears

#### Scenario: An environment without the dialog
- **WHEN** the setting is "Ask every time" and a branch is exported in an environment that cannot show the save dialog
- **THEN** the file is saved in the same folder as the note and that place is reported
