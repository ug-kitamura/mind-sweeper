## ADDED Requirements

### Requirement: Restructurings are compared before and after
A change that claims to keep behavior MUST be checkable with `node test/compare-builds.cjs <ref>`, which runs the interaction tests on the sources of `<ref>` and on the current ones and compares what each page holds after every step: the Markdown, the DOM, positions and sizes, menus, and a fixed list of computed styles of the elements and their `::before` and `::after`. What no step ends in, such as a hovered button, is not compared.

#### Scenario: A color changes
- **WHEN** a change alters only the color of something a page shows at the end of a step, and the comparison is run against the commit before it
- **THEN** the comparison reports the step and the element that differ

#### Scenario: Nothing changes
- **WHEN** the comparison is run on a change that only moves code
- **THEN** it reports that no step differs
