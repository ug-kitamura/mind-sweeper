## MODIFIED Requirements

### Requirement: CSS features the community review warns about
`styles.css` MUST NOT use multi-column layout (`columns`, a `column-*` property, `break-inside`), `clip-path` or the `:has()` selector, which the community review reports as warnings, nor `@property`, which is newer than these. `npm run check:structure` MUST fail when one of them appears, and MUST name the line. `grid-template-columns` is not one of them. The warnings the author decided to keep (`all: unset`, `!important` in presentation mode) are listed with their reasons in `docs/backlog.md`.

#### Scenario: A new rule uses :has()
- **WHEN** a pull request adds a rule to `styles.css` whose selector contains `:has(`
- **THEN** `npm run check:structure` fails and prints the line

#### Scenario: A grid
- **WHEN** a rule of `styles.css` sets `grid-template-columns`
- **THEN** `npm run check:structure` does not report it

#### Scenario: The help in a wide and in a narrow window
- **WHEN** the help is opened in a wide window and then in a pane narrower than two columns
- **THEN** its sections stand in two columns of about the same height, and in one column in the narrow pane, in the same order

#### Scenario: A registered custom property
- **WHEN** a pull request adds an `@property` rule to `styles.css`
- **THEN** `npm run check:structure` fails and prints the line
