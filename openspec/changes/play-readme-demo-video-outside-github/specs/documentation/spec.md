## MODIFIED Requirements

### Requirement: The README has a demo video
`README.md` and `README.ja.md` MUST have a section "Demo" with one video that goes through the main features of the plugin. The video MUST be without sound, MUST hold only sample content made for the purpose, and MUST show the pointer and the clicks. Each README MUST use the video with captions in its language. The section MUST hold the video in two forms, so that it plays both on GitHub and on pages that draw the README elsewhere: the address of a file uploaded through GitHub's editor, and a `<video>` element that points at a copy kept in `assets/`.

#### Scenario: Someone wants to see the plugin before installing it
- **WHEN** someone opens the README on GitHub and reaches "Demo"
- **THEN** a player shows a video that goes through the main features, with captions in the language of that README

#### Scenario: The README is drawn outside GitHub
- **WHEN** someone reads the README on Obsidian's community plugin page
- **THEN** "Demo" shows a player for the same video, not a plain link

#### Scenario: The video is retaken
- **WHEN** a change replaces the demo video
- **THEN** it replaces both the uploaded file's address and the copy in `assets/`, in both READMEs
