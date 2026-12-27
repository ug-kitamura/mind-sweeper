## ADDED Requirements

### Requirement: Pointer rules are decided apart from the screen
What a press, a hold, a first move, a release and a request for a menu do MUST be decided by functions in `src/ui/rules/pointer.ts` from the kind of pointer (a mouse, or a finger or a pen under the touch rules), the place pressed, the modifier keys and the state of the map. The pointer part MUST only gather these facts and carry out what the functions return. Unit tests MUST cover every rule for the mouse and for touch.

#### Scenario: Testing a rule for both kinds of pointer
- **WHEN** `npm run test:unit` is run
- **THEN** it is verified, without launching a browser, that releasing on a selected node without children starts editing with the mouse and does nothing with a finger

#### Scenario: Reading the rules
- **WHEN** someone wants to know what a long press does
- **THEN** the answer for the mouse and for touch is in one file, without reading the event handlers
