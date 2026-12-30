## MODIFIED Requirements

### Requirement: The README has a demo video
`README.md` and `README.ja.md` MUST have a section "Demo" with one video that goes through the main features, without sound, with sample content only and with the pointer and the clicks visible, captioned in the language of that README. The section MUST hold the video in two forms: the address of a file uploaded through GitHub's editor, and a `<video>` element that points at a copy kept in `assets/`.

#### Scenario: Someone wants to see the plugin before installing it
- **WHEN** someone opens the README on GitHub and reaches "Demo"
- **THEN** a player shows a video that goes through the main features, with captions in the language of that README

#### Scenario: A video file kept in the repository
- **WHEN** someone considers keeping only the copy in `assets/` and dropping the uploaded file's address
- **THEN** they keep both, because GitHub does not play a video file kept in the repository

#### Scenario: The README is drawn outside GitHub
- **WHEN** someone reads the README on Obsidian's community plugin page
- **THEN** "Demo" shows a player for the same video, not a plain link

#### Scenario: The video is retaken
- **WHEN** a change replaces the demo video
- **THEN** it replaces both the uploaded file's address and the copy in `assets/`, in both READMEs
