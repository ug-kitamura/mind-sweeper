# Design

## Decisions

- **A setting of the plugin, default unchanged.** The plugin is published, so an update must not move where today's users' files go. Following Obsidian's attachment setting unconditionally was the other candidate; its default is the vault root and it applies to the whole vault, so it is offered as a choice and not forced.
- **Only images and videos follow the setting** (the author's idea: "only when images and videos are brought in from outside"). Other files stay beside the note; they are the materials of the note, not its pictures.
- **The folder name `assets` is fixed.** A free-text name would need a new kind of row in the settings tab, and a user who wants another name or place can choose "Obsidian's attachment folder" and set it there.
- **The rule is in the domain** (`importFolder` in `domain/names.ts`): the folder for a file, or null for "ask Obsidian". The Obsidian layer only carries it out.
- **Obsidian's place** is asked with `fileManager.getAvailablePathForAttachment(name, notePath)` (public since 1.5.7; `minAppVersion` is 1.8.7). It creates the folder and numbers a duplicate name ("name 1.png", the same form as ours).
- **The `assets` folder is created when the first file is saved there**, not when the setting is chosen.
- An unknown value in `data.json` goes back to "Same folder as the note".

## Not done

- Moving files that were imported before the setting was changed.
- A setting for files that are not images or videos.
