## ADDED Requirements

### Requirement: Exports run one after another
When an export of a map is asked for while another export of the same map is still being made, it MUST wait until that one has ended and then be made, whether that one succeeded or failed. None MUST be dropped or refused for this reason, and no node of the exported branch MUST be missing or blank because of another export. Each export MUST have its own message: "Exporting…" from when it is asked for, replaced in place by its own result.

#### Scenario: A small branch right after a large one
- **WHEN** on an unfolded map of more than 1,000 nodes a chapter outside the pane is exported, and a small node is exported before the first picture is done
- **THEN** both files are made, the picture of the chapter shows every node of it, and both pictures are the same as when they are exported alone

#### Scenario: The messages of two exports
- **WHEN** two branches are exported one right after the other
- **THEN** two messages "Exporting…" are shown, and each changes to the place of its own file when that one is done

#### Scenario: The first one fails
- **WHEN** an export fails while another one waits for it
- **THEN** the failure is reported and the other one is made

### Requirement: An export draws the map as it is when its turn comes
The picture MUST show the map as it is when the export is drawn, not as it was when the export was asked for. An input field that is open at that moment MUST be committed first, exactly as when an export is asked for. An export whose map is gone when its turn comes, because another note was loaded or the view was closed, MUST be given up without an error in the console: in the first case the map says that it could not export, in the second nothing is shown.

#### Scenario: A node is being edited when the turn comes
- **WHEN** a large export is running, a chapter is exported too, and while that one waits a node of the chapter is being typed in
- **THEN** the typed text is committed when the turn of the chapter comes, and its picture shows the node with that text and no input field, the same as when it is exported afterwards

#### Scenario: A fold is changed while an export waits
- **WHEN** a branch of a chapter is folded while the export of that chapter waits for another one
- **THEN** the picture shows the branch folded

#### Scenario: Another note is loaded while exports wait
- **WHEN** exports wait, and another note is loaded in the same view
- **THEN** no file is made for them, one message says that it could not export, nothing is reported to the console, and the new note can be exported

#### Scenario: The view is closed while exports wait
- **WHEN** exports wait, and the view is closed
- **THEN** no file is made for them, and nothing is shown or reported to the console
