## ADDED Requirements

### Requirement: One screen part writes to the editor
In the `ui` layer only the coordinator and the commands part MUST receive the editor in a form that can change it. Every other part MUST receive a read-only form; the input field part alone also receives the entry points of an input session, to hand over what is typed. For any other change a part MUST ask the commands part, which makes the call to the editor and the screen follow-up that belongs to it. The structure check MUST verify where the changeable forms are imported.

#### Scenario: A part calls a changing command
- **WHEN** code that calls a command that changes the selection is written in the pointer part
- **THEN** the type check of `npm run build` fails

#### Scenario: Importing the changeable editor
- **WHEN** a pull request imports the changeable editor in a part other than the commands part
- **THEN** the structure check fails
