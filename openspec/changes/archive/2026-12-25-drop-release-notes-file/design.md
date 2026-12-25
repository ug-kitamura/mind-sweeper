## Context

`release-notes-and-existing-release` added two things to the release workflow: attaching files to a release that already exists, and using `.github/release-notes/<version>.md` as the notes when the workflow creates the release. The second was there for the first release, whose generated notes would have listed the whole history.

## Decisions

- **Remove the notes file mechanism instead of keeping it unused.** The author's way of releasing from now on is: create the release on GitHub with a new tag, press "Generate release notes", edit, publish; the workflow attaches the files. Hand-written text goes into that form, so a second place for notes would only be something to forget. This follows the project's policy of few features and no special cases.
- **A pushed tag without a release still works** and gets generated notes, as before `release-notes-and-existing-release`.

## Risks / Trade-offs

- Notes are no longer reviewed in a pull request. They can be edited on GitHub at any time after publishing.
