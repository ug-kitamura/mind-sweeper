## ADDED Requirements

### Requirement: Elements are made with Obsidian's helpers
Code under `src/` MUST make elements with the helpers Obsidian adds to nodes (`createEl`, `createDiv`, `createSpan`, `createSvg`), called on the node the element goes into. It MUST NOT call `createElement`, `createElementNS` or `createDocumentFragment`, nor define a function named like a helper. The `ui` layer uses them without importing `obsidian`. Where Obsidian is not there, the test harness MUST install stand-ins; the source MUST NOT hold a second way.

#### Scenario: A part calls createElement
- **WHEN** a pull request calls `doc.createElement("div")` in a file under `src/`
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: A function named like a helper
- **WHEN** a pull request defines a function named `createEl` in a file under `src/`
- **THEN** the structure check fails

#### Scenario: On the test harness
- **WHEN** the interaction tests run in a browser without Obsidian
- **THEN** the map is built through the stand-ins of the harness, and no file under `src/` tells the two cases apart

#### Scenario: A map in another window
- **WHEN** the map is shown in another window than the one the plugin was loaded in, with thumbnails, the viewer and the help
- **THEN** every element belongs to the document of that window, and the pictures are shown
