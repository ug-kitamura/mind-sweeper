## MODIFIED Requirements

### Requirement: Leading icon
When the text of a heading, bullet, numbered or text node starts with one of the fixed 21 emoji (💡 ⭐ 🔥 ❓ ❗ ⚠️ ✔️ ❌ ✏️ 🚩 📌 🔍 👍 ❤️ 🙏 🙂 😃 😐 😞 🤖 👤) and whitespace or the end of the line follows right after, that emoji MUST be read as the leading icon. The presence or absence of the variation selector (U+FE0F) MUST NOT matter. The icon MUST stay in the Markdown as the emoji character, and no other marker or attribute MUST be added. When an icon is set, the emoji and one space MUST be inserted at the start of the text (after the leading marker `- `, `## `, `- [ ] `). If there is already a leading icon, it MUST be replaced (one leading icon per node). When the same icon is set again, the emoji and the space after it MUST be removed. It MUST NOT be set on the root (the file name) or on code, quotes and tables. Setting or removing an icon MUST NOT change other lines.

#### Scenario: Set
- **WHEN** 💡 is set on the node `## Policy`
- **THEN** that line of the file becomes `## 💡 Policy` and no other line changes

#### Scenario: An item with a checkbox
- **WHEN** ⭐ is set on the node `- [ ] Read the materials`
- **THEN** that line of the file becomes `- [ ] ⭐ Read the materials`

#### Scenario: Replace
- **WHEN** ⭐ is set on the node `- 💡 Idea`
- **THEN** the text becomes `⭐ Idea`

#### Scenario: Remove
- **WHEN** 💡 is set again on the node `- 💡 Idea`
- **THEN** the text becomes `Idea`

#### Scenario: An emoji in the middle
- **WHEN** 💡 is set on the node `- Idea 💡 part 2`
- **THEN** the text becomes `💡 Idea 💡 part 2` (the emoji in the middle is not a leading icon)

#### Scenario: The form without the selector
- **WHEN** ⚠️ is set again on the node `- ⚠ Caution` (the form without U+FE0F)
- **THEN** the text becomes `Caution` (it is read as the same icon and removed)

#### Scenario: An empty node
- **WHEN** 💡 is set on the empty bullet `-`, which has only the marker
- **THEN** that line of the file becomes `- 💡`

#### Scenario: An icon added later
- **WHEN** a note has the line `- 👤 Ask the librarian`, written before 👤 became one of the fixed emoji
- **THEN** 👤 is read as the leading icon of that node, and the file is not changed

#### Scenario: An emoji outside the list
- **WHEN** 💡 is set on the node `- 🚀 Launch`
- **THEN** the text becomes `💡 🚀 Launch` (🚀 is not one of the fixed emoji and stays as text)
