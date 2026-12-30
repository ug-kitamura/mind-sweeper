## ADDED Requirements

### Requirement: What is done while a picture is made does not reach it
Once the turn of an export has come and the map is drawn for it, what is done on the map MUST NOT reach the picture and MUST NOT be held up by it: selecting, folding, editing, undo, zooming, a change of the file from outside, and loading another note in the same view. The export MUST be finished, saved under the name of the note it was asked for, and reported. While the picture is made, the map MUST look and work as usual (the color of the selection stays).

#### Scenario: Another note is loaded while a picture is made
- **WHEN** the whole of a map of 160 nodes is exported, and shortly after the drawing began another note is loaded in the same view
- **THEN** the picture is saved under the name of the first note, it is the same as when nothing is done during the export, and "Exported: " with its place is shown

#### Scenario: Working on while a picture is made
- **WHEN** shortly after the drawing of a picture began another node is selected, a branch is folded, or a node is typed in
- **THEN** the selection color, the fold or the input field shows on the map at once and stays, nothing typed is lost or committed, and the picture is the same as when nothing is done during the export

### Requirement: Closing the view while a picture is made
When the view is closed while the picture is not complete yet, the export MUST be given up: no file is made, and nothing is shown or reported to the console. A picture that is complete at that moment MUST still be saved.

#### Scenario: The view is closed while a picture is made
- **WHEN** the view is closed shortly after the drawing of a picture began
- **THEN** no file is made, and nothing is shown or reported to the console

### Requirement: An export waits while its pane is not shown
While the pane of the map is not shown (another tab is in front of it), an export that has not yet read the map to the end MUST wait, and it MUST go on by itself when the pane is shown again. Its picture MUST be the same as when the pane is shown all the time. "Exporting…" MUST stay until then. When the view is closed instead, the export MUST be given up as when the view is closed while a picture is made.

#### Scenario: Another tab is shown while a picture is made
- **WHEN** shortly after the drawing of a picture began another tab is shown in front of the map, and a while later the map is shown again
- **THEN** no file is made while the map is hidden, the picture is saved after it is shown again, and it is the same as when nothing is done during the export

#### Scenario: The hidden map is closed
- **WHEN** the tab of the map is hidden during an export and then closed
- **THEN** no file is made, and nothing is reported to the console
