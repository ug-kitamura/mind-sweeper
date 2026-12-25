## MODIFIED Requirements

### Requirement: Language of the documents
`README.md`, `AGENTS.md`, the documents under `docs/` and the specs under `openspec/specs/` MUST be written in English. Comments in the source, tests and configuration files MUST be written in English. A change in progress under `openspec/changes/` (its proposal, design, spec deltas and task list) MAY be written in Japanese or in English. Before a change is archived, its spec deltas MUST be in English, so that archiving writes only English into `openspec/specs/`; deltas written in Japanese MUST be translated first. The proposal, design and task list of an archived change MAY stay in the language they were written in. Changes already in `openspec/changes/archive/` MUST stay as they were written. Japanese sample text MAY stay in tests and in spec scenarios where it checks or shows the handling of Japanese.

#### Scenario: A new change
- **WHEN** a new change is written under `openspec/changes/`
- **THEN** its proposal, design, spec deltas and task list are in Japanese or in English

#### Scenario: Archiving a change written in Japanese
- **WHEN** a change whose spec deltas are in Japanese is about to be archived
- **THEN** the spec deltas are translated into English first, and the specs under `openspec/specs/` are in English after the archive

#### Scenario: The archive
- **WHEN** someone opens a change archived before the documents became English, or the proposal of a change that was written in Japanese
- **THEN** it is still in the language it was written in
