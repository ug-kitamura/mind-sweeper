# keyboard-operations

## ADDED Requirements

### Requirement: Matching characters of a suggestion are bold
When something has been typed after `[[`, the characters of a suggestion's name by which it was found MUST be bold, also when they are in separate places. The folder below the name MUST NOT be bold, also when a `/` is typed and the folder matches; the characters that match in the name are bold then too. The label of the extension MUST NOT change with what is typed. When nothing has been typed, nothing MUST be bold.

#### Scenario: Part of the name matches
- **WHEN** `[[search` is typed and `Related research.md` is suggested
- **THEN** `search` in its name is bold and the rest of the name is not

#### Scenario: Separate places
- **WHEN** `[[road 2` is typed and `Roadmap 2027.md` is suggested
- **THEN** `Road` and `2` are bold and `map` between them is not

#### Scenario: The folder matches too
- **WHEN** `[[plans/ro` is typed and `Plans/Roadmap.md` is suggested
- **THEN** `Ro` in the name is bold and the folder `Plans/` is not

#### Scenario: Only the extension matches
- **WHEN** `[[png` is typed and `photo.png` is suggested
- **THEN** its label `PNG` looks the same as when nothing is typed, and nothing in the name is bold

#### Scenario: Nothing typed
- **WHEN** only `[[` is typed
- **THEN** no character of the suggestions is bold
