# documentation

## MODIFIED Requirements

### Requirement: The README describes files and network use
The README MUST state that the plugin sends nothing over the network and that the only network access is loading an image or video that a note embeds by an `http(s)` address, and MUST list the situations where it reads or writes files outside the vault (importing outside files, exporting with "Ask every time", the clipboard), as the Obsidian community plugin policy requires. It MUST also state that the names of the files in the vault (notes and others) are listed to show the `[[` suggestions, and that the list stays inside Obsidian. A change that adds or alters such a situation MUST update this section in the same change.

#### Scenario: A new situation that reads outside files
- **WHEN** a feature that reads a file outside the vault is added
- **THEN** the "Files and network use" section of the README describes that situation

#### Scenario: A note embeds a web image
- **WHEN** someone reads "Files and network use" to learn whether the plugin accesses the network
- **THEN** it says that nothing is sent, and that an image or video embedded by an `http(s)` address is loaded from that address

#### Scenario: The listing says the plugin lists the vault's files
- **WHEN** someone who saw "Vault enumeration" on the plugin's listing reads "Files and network use"
- **THEN** it says that the names of the files are listed only to suggest link targets while typing `[[`
