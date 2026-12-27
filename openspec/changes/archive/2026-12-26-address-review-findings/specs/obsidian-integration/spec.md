## MODIFIED Requirements

### Requirement: Language of the wording
The language of the wording of menus, buttons, commands, settings and notices MUST be selectable with the setting "Language". The choices MUST be the three "Follow Obsidian", "English" and "日本語", and the default MUST be "Follow Obsidian". With "Follow Obsidian", the wording MUST be Japanese when Obsidian's language is Japanese and English otherwise. Obsidian's language MUST be read with Obsidian's own API (`getLanguage()`); the plugin MUST NOT read Obsidian's local storage. With "English" or "日本語", it MUST be in that language regardless of Obsidian's language. The choices "English" and "日本語" MUST always be shown as the name of the language in that language. When the setting is changed, the settings screen, the menus, the messages at the bottom right and newly opened maps MUST use the chosen language at once. Command names, the ribbon button and the buttons of maps that are already open may change only after Obsidian is reloaded, and the description of the setting MUST say so. When `data.json` has no language setting or an unknown value, it MUST be treated as "Follow Obsidian".

#### Scenario: English
- **WHEN** Obsidian's language is set to English, the setting "Language" is left at the default, a map is opened and a node is right-clicked
- **THEN** the menu items are in English

#### Scenario: Obsidian in Japanese, setting English
- **WHEN** Obsidian's language is Japanese, the setting "Language" is set to "English" and a node is right-clicked
- **THEN** the menu items are in English

#### Scenario: Obsidian in English, setting Japanese
- **WHEN** Obsidian's language is English, the setting "Language" is set to "日本語" and a node is right-clicked
- **THEN** the menu items are in Japanese

#### Scenario: data.json from an earlier version
- **WHEN** the plugin is loaded in a vault whose `data.json` has no language setting
- **THEN** the wording follows Obsidian's language

## ADDED Requirements

### Requirement: Settings appear in Obsidian's settings search
On Obsidian 1.13.0 or later, the settings tab MUST provide its settings to Obsidian as setting definitions, so that each setting can be found by name with the search of Obsidian's settings screen. On older Obsidian, the settings tab MUST draw the settings itself. Both ways MUST show the same settings in the same order with the same wording, choices and ranges, and MUST save and apply a changed value in the same way. A number outside its range MUST NOT be saved as typed.

#### Scenario: Searching for a setting
- **WHEN** on Obsidian 1.13.0 or later, someone types "indent" into the search of Obsidian's settings screen (wording in English)
- **THEN** "Default indentation" of Mind Sweeper is among the results

#### Scenario: Older Obsidian
- **WHEN** the settings tab of Mind Sweeper is opened on Obsidian 1.12
- **THEN** "Language" and the five settings are shown, as on later versions

#### Scenario: A number outside the range, Obsidian 1.13.0 or later
- **WHEN** 500 is typed into "Characters per line"
- **THEN** Obsidian shows its message that the value must be 200 or less beside the field, and the saved value does not change

#### Scenario: A number outside the range, older Obsidian
- **WHEN** 500 is typed into "Characters per line"
- **THEN** 200 is saved and applied to open maps

#### Scenario: Changing the language redraws every row
- **WHEN** on Obsidian 1.13.0 or later, "Language" is changed from "Follow Obsidian" to "English" while Obsidian is in Japanese
- **THEN** every row of the tab, the "Language" row included, is shown in English at once
