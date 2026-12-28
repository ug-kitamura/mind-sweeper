# tool-palette Specification

## Purpose
Adds and removes node icons and formatting from the panel at the top right of the map. While editing, it handles the formatting of the selected range and the right-click menu.

## Requirements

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

### Requirement: Collapsing the panel
The panel MUST be collapsible with the button at its top right. When collapsed, only one button for opening it MUST remain at the top right. Pressing that button MUST restore the panel.

#### Scenario: Collapse and open
- **WHEN** the button at the top right of the panel is pressed, and then the remaining button is pressed
- **THEN** the first press hides the icons and leaves one button, and the second press restores the panel

### Requirement: Icon buttons
Pressing an icon button MUST toggle the leading icon of the selected node (`Leading icon` in `markdown-node-mapping`). When several nodes are selected, it MUST act on all of them: if all have the same icon it MUST remove it from all, otherwise it MUST set that icon on all. The root, and code, quote and table nodes, MUST NOT change. One "Undo" MUST revert it. Pressing a button MUST NOT change the focus or the selection of the map. When pressed while editing, the edit MUST be committed first and the icon then set on that node.

#### Scenario: Set
- **WHEN** the node `- Idea` is selected and the light bulb button is pressed
- **THEN** that line of the file becomes `- 💡 Idea` and the same node stays selected

#### Scenario: Remove
- **WHEN** the node `- 💡 Idea` is selected and the light bulb button is pressed
- **THEN** that line of the file becomes `- Idea`

#### Scenario: Replace
- **WHEN** the node `- 💡 Idea` is selected and the star button is pressed
- **THEN** that line of the file becomes `- ⭐ Idea`

#### Scenario: Several nodes
- **WHEN** the two nodes `- 💡 A` and `- B` are selected and the light bulb button is pressed
- **THEN** both lines start with 💡, and one `Ctrl+Z` reverts it

#### Scenario: Table
- **WHEN** a table node is selected and the light bulb button is pressed
- **THEN** nothing changes

#### Scenario: Pressed while editing
- **WHEN** the node `- Idea` is edited to `Idea 2` and, without committing, the light bulb button is pressed
- **THEN** the edit is committed and that line of the file becomes `- 💡 Idea 2`

### Requirement: Format buttons
When not editing, the bold, italic and highlight buttons of the panel MUST toggle the format of the whole text of the selected node (all of them when several are selected), with the same result as the same items of the right-click menu. While editing, they MUST toggle the format of the range selected in the input and keep editing (`Range formatting` in `markdown-node-mapping`). They MUST do nothing when no range is selected while editing, and while editing a code block or the root.

#### Scenario: Make the whole text bold
- **WHEN** the node `- Background` is selected and the bold button of the panel is pressed
- **THEN** that line of the file becomes `- **Background**`

#### Scenario: Make a range bold while editing
- **WHEN** the node `- Background and purpose` is edited, "purpose" is selected and the bold button of the panel is pressed
- **THEN** the input becomes `- Background and **purpose**` and editing continues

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
While the panel is open on a phone, pressing an icon button or a format button MUST collapse it. Pressing the map outside the panel MUST collapse it too, and that press MUST also do what it usually does.

#### Scenario: Choose an icon on a phone
- **WHEN** on a phone a node is selected, the panel is opened and the light bulb button is pressed
- **THEN** the node gets 💡 and the panel collapses

#### Scenario: Press outside on a phone
- **WHEN** on a phone the panel is open and another node on the map is tapped
- **THEN** that node is selected and the panel collapses
