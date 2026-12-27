## ADDED Requirements

### Requirement: One screen part writes to the editor
In the `ui` layer only the coordinator and the commands part MUST receive the editor in a form that can change it, and only the input field part MUST receive the entry points of an input session. Every other part MUST receive a read-only form. The commands part MUST settle the open input, run the command, bring the result into view and update the screen in one place. The structure check MUST verify where the changeable form is imported.

#### Scenario: A part calls a changing command
- **WHEN** code that calls a command that changes the selection is written in the pointer part
- **THEN** the type check of `npm run build` fails

#### Scenario: Importing the changeable editor
- **WHEN** a pull request imports the changeable editor in a part other than the commands part
- **THEN** the structure check fails
