## ADDED Requirements

### Requirement: Panel starts collapsed on a phone
On a phone the panel MUST start collapsed every time a map is opened, whatever state is remembered, so that it does not cover the map. Opening and collapsing it on a phone MUST NOT change the remembered state. On desktop and on tablets the panel MUST behave as before (`Collapsing the panel`).

#### Scenario: Open a map on a phone
- **WHEN** a map is opened on a phone, with the panel remembered as open
- **THEN** only the button for opening the panel is shown at the top right

#### Scenario: Remembered state
- **WHEN** the panel is opened and collapsed on a phone
- **THEN** the remembered state of the panel does not change

#### Scenario: Tablet
- **WHEN** a map is opened on a tablet, with the panel remembered as open
- **THEN** the panel is open

### Requirement: Panel collapses after use on a phone
While the panel is open on a phone, pressing an icon button or a format button that takes effect MUST collapse it. Pressing the map outside the panel MUST collapse it too, and that press MUST also do what it usually does.

#### Scenario: Choose an icon on a phone
- **WHEN** on a phone a node is selected, the panel is opened and the light bulb button is pressed
- **THEN** the node gets 💡 and the panel collapses

#### Scenario: Press outside on a phone
- **WHEN** on a phone the panel is open and another node on the map is tapped
- **THEN** that node is selected and the panel collapses
