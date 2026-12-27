## ADDED Requirements

### Requirement: Reading the previous and next ahead in the modal
While the modal is open, the image or gif just before and just after the one shown (in the order of switching) MUST be read and decoded ahead, once the one shown has loaded, so that switching to it shows it at once. The one shown before a switch MUST stay ready too. Videos MUST NOT be read ahead, and an image at an outside address (`https://…`) MUST NOT be requested before it is shown. No more than the previous and the next MUST be kept, and all of it MUST be dropped when the modal closes.

#### Scenario: Next
- **WHEN** the modal shows an image, the next one is an image of the vault, and `→` is pressed after a moment
- **THEN** the next image is already loaded when it appears

#### Scenario: Back
- **WHEN** `→` and then `←` are pressed in the modal of an image
- **THEN** the first image is already loaded when it appears again

#### Scenario: A video is next
- **WHEN** the modal shows an image and the next one is a video
- **THEN** the video is not read until it is switched to, and then shows its first frame and a ▶ as before

#### Scenario: An outside address is next
- **WHEN** the modal shows an image and the next one is an image at an outside address
- **THEN** nothing is requested from that address until it is switched to

#### Scenario: Close
- **WHEN** the modal is closed
- **THEN** nothing read ahead is kept
