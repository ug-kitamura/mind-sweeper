## ADDED Requirements

### Requirement: Pointer rules are decided apart from the screen
What a press, a hold, a first move, a release without moving and a request for a menu do MUST be decided by functions in `src/ui/rules/pointer.ts` from facts such as the kind of pointer (a mouse, or a finger or a pen under the touch rules), the place, the modifier keys and the state of the map. The pointer part MUST carry out their answers. What several fingers do together (the pinch) stays in the part. Unit tests MUST cover these functions for the mouse and for touch.

#### Scenario: Testing a rule for both kinds of pointer
- **WHEN** `npm run test:unit` is run
- **THEN** it is verified, without launching a browser, that releasing on a selected node without children starts editing with the mouse and only selects with a finger

#### Scenario: Reading the rules
- **WHEN** someone wants to know what a long press does
- **THEN** the answer for the mouse and for touch is in one file, without reading the event handlers
