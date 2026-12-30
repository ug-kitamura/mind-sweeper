## ADDED Requirements

### Requirement: Exports run one after another
When an export of a map is asked for while another export of the same map is still being made, it MUST wait until that one has ended and then be made, whether that one succeeded or failed. None MUST be dropped or refused for this reason, and each picture MUST be the same as when it is exported alone. Each export MUST have its own message: "Exporting…" from when it is asked for, replaced in place by its own result.

#### Scenario: A small branch right after a large one
- **WHEN** on an unfolded map of more than 1,000 nodes a chapter outside the pane is exported, and a small node is exported before the first picture is done
- **THEN** both files are made, the picture of the chapter shows every node of it, and both pictures are the same as when they are exported alone

#### Scenario: The messages of two exports
- **WHEN** two branches are exported one right after the other
- **THEN** two messages "Exporting…" are shown, and each changes to the place of its own file when that one is done

#### Scenario: The first one fails
- **WHEN** an export fails while another one waits for it
- **THEN** the failure is reported and the other one is made
