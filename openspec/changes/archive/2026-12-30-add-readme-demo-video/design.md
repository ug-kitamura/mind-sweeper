## Context

GitHub plays a video in a README only when the file was uploaded through GitHub's own editor, which stores it outside the repository and leaves an address (`https://github.com/user-attachments/assets/…`) on a line of its own. An `.mp4` committed to the repository and referenced by a path is not played. The author uploaded one video per language this way.

## Decisions

- The video stays an uploaded attachment, not a file in `assets/`. A file in the repository would not play on GitHub, and a GIF of the whole video is heavy (about 6 MB at 800px wide and 10 frames a second, measured on the English one).
- The spec describes the section by its purpose (one video through the main features, without sound, sample content only, one per language) and does not fix its length or its list of steps, so that the video can be retaken as features change without a spec change.
- The animation of the video drop is removed and not replaced: the demo video shows the same steps with the pointer and the clicks marked. The requirement that asked for it is replaced by one that covers only the picture of block nodes.
- The picture at the top, the picture of block nodes and the picture of a phone stay. The first is paired with the sample note printed under it, the second shows the mark of a table cut partway (not in the video), and the video does not show a phone.

## Risks

- Outside GitHub (Obsidian's community plugin page, the plugin screen inside the app) the address may be shown as a plain link instead of a player. This was not confirmed when this change was written. If it shows as a link, a still picture or a short GIF that links to the video can be added by a later change.
- The uploaded files are not in the repository, so the repository holds no copy of the video. The author keeps the source and the script.
