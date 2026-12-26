## MODIFIED Requirements

### Requirement: Placement and order of the panel
A panel of tools and icons MUST be placed at the top right of the map screen, over the map. The panel MUST have three columns, with the tools (bold, italic, highlight) in the top row and the icons below. The icons are the following 21, in this order, so that each row of three holds one category: 💡 ⭐ ❤️, ❓ ❗ ⚠️, ✔️ ❌ ✏️, 🚩 📌 🔍, 👍 🙏 🔥, 🙂 😃 😐, 😞 🤖 👤. Clicks, drags and wheel movement over the panel MUST NOT pan the map or change the selection. The search button MUST NOT be placed in the panel (`Map-wide buttons and commands` in `obsidian-integration`); the 🔍 icon is a node icon and MUST NOT open the search.

#### Scenario: Open panel
- **WHEN** a map is opened
- **THEN** the panel is at the top right, with three tools in one row and 21 icons below in three columns and seven rows. There is no search button

#### Scenario: Rows by category
- **WHEN** the panel is open
- **THEN** the second row of icons is ❓ ❗ ⚠️, the third is ✔️ ❌ ✏️, and the four faces, the robot and the person fill the last two rows

#### Scenario: Dragging over the panel
- **WHEN** the mouse is pressed and moved over the panel
- **THEN** the map does not move

### Requirement: Look of the panel
The buttons of the panel MUST be shown as line drawings, not as colored emoji. The lines MUST be a single gray, and the button under the mouse MUST use the accent color. The button of an icon that the selected node has, and the button of a format that covers the whole text of the selected node, MUST be shown with accent-colored lines on a pale accent-colored background. Each button MUST have a tooltip with its name. The drawings of ❗ and ❓ MUST be the bare marks, without a circle around them.

#### Scenario: An icon that is set
- **WHEN** the node `- 💡 Idea` is selected
- **THEN** only the light bulb button of the panel is shown in the accent color

#### Scenario: A node that is bold as a whole
- **WHEN** the node `- **Background**` is selected
- **THEN** the bold button of the panel is shown in the accent color

#### Scenario: Marks without a circle
- **WHEN** the panel is open
- **THEN** the buttons of ❗ and ❓ show only the mark, with no circle around it
