## ADDED Requirements

### Requirement: No export on mobile
On Obsidian's mobile app (a phone or a tablet) the menu of a node MUST NOT offer the items that export to PNG or PDF. Saving the file is built for desktop only. On desktop the menu MUST keep them.

#### Scenario: The node menu on a phone
- **WHEN** on a phone the menu of a node is opened by a long press
- **THEN** it has no item that exports to PNG or to PDF

#### Scenario: The node menu on desktop
- **WHEN** on desktop a node is right-clicked
- **THEN** the menu has the items that export to PNG and to PDF
