## ADDED Requirements

### Requirement: Search bar in a narrow pane
The search bar MUST stay inside the map with 10px free on each side, however narrow the pane is. In a pane narrower than the bar's usual width (a phone), the bar MUST be as wide as that allows and the input MUST get narrower; the count and the previous, next and close buttons MUST keep their size. In a wider pane the bar MUST keep its usual width at the center. On a phone, while the bar is shown, the icon panel MUST sit below the bar so that the two do not overlap.

#### Scenario: A phone
- **WHEN** the search bar is opened on a phone 390px wide
- **THEN** the bar is 370px wide with 10px free on each side, its three buttons are 26px wide, and the button that opens the panel is below the bar

#### Scenario: A wide pane
- **WHEN** the search bar is opened in a pane 1000px wide
- **THEN** the bar is at the center with an input 220px wide, as before

#### Scenario: The bar is closed on a phone
- **WHEN** the search bar is closed on a phone
- **THEN** the panel is back at the top right corner
