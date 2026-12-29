## ADDED Requirements

### Requirement: The mark of a lifted node ends when the view pans
On Obsidian's mobile app, a node that a finger or a pen has lifted (`Menu from a long press of a finger`) and that cannot be moved (the root) MUST lose its mark as soon as the finger moves and the view starts to pan. The mark MUST NOT come back when the finger is lifted.

#### Scenario: The root held and then moved
- **WHEN** on a phone a finger is held on the root for 0.6 seconds and then moved 80px
- **THEN** the view pans, and the root is no longer marked as lifted while the finger is still down

#### Scenario: The finger is lifted after the pan
- **WHEN** on a phone a finger is held on the root for 0.6 seconds, moved 80px and lifted
- **THEN** the root is not marked as lifted, and no menu is shown
