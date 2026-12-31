## ADDED Requirements

### Requirement: The stand-ins refuse what Obsidian refuses
The stand-ins of the test harness for Obsidian's helpers MUST do what the real functions do, not only what `obsidian.d.ts` says, and MUST throw where those throw. An SVG element MUST be made with at most one class: Obsidian's `createSvg` throws on a class with a space. Further classes are added to the element afterwards.

#### Scenario: Two classes for createSvg
- **WHEN** a pull request calls `svg.createSvg("path", "a b")` in a file under `src/`
- **THEN** the structure check fails, and an interaction test that reaches the call fails with the error that Obsidian throws

#### Scenario: Lines of a large map
- **WHEN** "Expand all" makes a map show more than 400 nodes, with stand-ins that throw like Obsidian
- **THEN** every node but the root has its line, and the map is fitted
