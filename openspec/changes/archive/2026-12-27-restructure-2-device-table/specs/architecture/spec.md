## ADDED Requirements

### Requirement: One device table
What differs between desktop, a tablet and a phone MUST be written in a single table (`src/ui/rules/device.ts`), one named entry per difference, with a value for every device. Code outside the table MUST NOT compare the kind of device; it MUST read the entry it needs. Only `src/obsidian/device.ts` MUST read Obsidian's `Platform`. The structure check MUST verify both.

#### Scenario: A part compares the kind of device
- **WHEN** a pull request compares the kind of device with `"phone"` in a screen part
- **THEN** the structure check fails and prints the file name, the line and the rule that is broken

#### Scenario: Reading the platform elsewhere
- **WHEN** a pull request reads `Platform` in the view
- **THEN** the structure check fails

#### Scenario: A difference without a value for a device
- **WHEN** an entry is added to the table with no value for tablets
- **THEN** the type check of `npm run build` fails
