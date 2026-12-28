## MODIFIED Requirements

### Requirement: Momentum after a fast swipe
On Obsidian's mobile app, when a finger or a pen that is panning the view is lifted while still moving at 300px per second or faster, the view MUST keep moving in the same direction and slow down gradually until it stops. Lifted while moving more slowly, or after it has stopped, it MUST leave the view where it is. Putting a finger on the map MUST stop the movement at once. The mouse, and a finger or a pen on desktop, MUST NOT have momentum, and neither does anything when animation is off.

#### Scenario: Flick the background on a phone
- **WHEN** on a phone a finger moves 200px to the right over the background in 0.1 seconds and is lifted without stopping
- **THEN** the view keeps moving to the right after the finger is lifted, more and more slowly, and stops within a second

#### Scenario: Slow swipe on a phone
- **WHEN** on a phone a finger moves 200px over the background in 2 seconds and is lifted
- **THEN** the view has moved 200px and does not move after the finger is lifted

#### Scenario: Stop before lifting
- **WHEN** on a phone a finger moves fast over the background, stays still for 0.2 seconds and is lifted
- **THEN** the view does not move after the finger is lifted

#### Scenario: Touch while the view is still moving
- **WHEN** on a phone the view is still moving after a flick and a finger is put on the map
- **THEN** the view stops there

#### Scenario: Flick with a pen on a tablet
- **WHEN** on a tablet a pen moves 200px to the right over the background in 0.1 seconds and is lifted without stopping
- **THEN** the view keeps moving to the right after the pen is lifted, more and more slowly, and stops within a second, as with a finger

#### Scenario: Drag with the mouse
- **WHEN** on desktop the background is dragged fast with the mouse and released
- **THEN** the view does not move after the button is released
