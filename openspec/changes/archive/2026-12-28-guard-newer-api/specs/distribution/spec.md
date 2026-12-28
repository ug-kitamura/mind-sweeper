## ADDED Requirements

### Requirement: APIs newer than the minimum Obsidian version
A call of an Obsidian API that is newer than `minAppVersion` MUST be guarded with `requireApiVersion()` for the version that introduced it, in the same function as the call, also where the surrounding code only runs on that version or later, so that the community review can tell that the call is safe.

#### Scenario: Redrawing the settings tab
- **WHEN** the settings tab redraws itself with `update()` (Obsidian 1.13.0 or later) after the language changes, while `minAppVersion` is `1.8.7`
- **THEN** the function that calls `update()` calls it only where `requireApiVersion("1.13.0")` is true
