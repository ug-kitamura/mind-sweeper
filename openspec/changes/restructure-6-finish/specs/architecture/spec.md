## ADDED Requirements

### Requirement: Restructurings are compared before and after
A change that claims to keep behavior MUST be checkable with `node test/compare-builds.cjs <ref>`, which runs the interaction tests on the sources of `<ref>` and on the current ones and compares what the screen holds after every step: the Markdown, the shape of the DOM, positions and sizes, the contents of menus, and the computed styles of the elements and of their `::before` and `::after`.

#### Scenario: A color changes
- **WHEN** a change alters only a color in `styles.css` and the comparison is run against the commit before it
- **THEN** the comparison reports the step and the element that differ

#### Scenario: Nothing changes
- **WHEN** the comparison is run on a change that only moves code
- **THEN** it reports that no step differs
