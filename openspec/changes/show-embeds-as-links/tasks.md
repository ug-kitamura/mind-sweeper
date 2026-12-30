## 1. Tests first (they fail on `main`)

- [ ] 1.1 `test/obsidian-mock.ts`: the renderer expands an embed that reaches it (`![[…]]` and `![](…)`, outside inline code) into a `span.internal-embed` that holds other text, as Obsidian draws the target; an embed of an outside address becomes an `<img>`; `![](…)`-free links `[text](path)` become `a.internal-link`; `[[target|text]]` reads "text", also with `\|` in a table
- [ ] 1.2 `test/markdown.test.ts`, `findMedia`: parentheses in a path, an escaped `!`, and that the cases of today read the same
- [ ] 1.3 `test/markdown.test.ts`, `embedsToLinks`: both forms; heading, block, the note itself, PDF, audio, canvas, `mkv`; text, size, text and size, `\|`; no text (decoded name, without `.md`, characters escaped; `![](#Heading)`); `<path with spaces>` and a title kept; several in one text; left as they are: images and videos, outside addresses (`https:`, `data:`), inline code, escaped `!`, `![[]]`, ordinary links; a text without embeds is returned as it is
- [ ] 1.4 `test/markdown.test.ts`, `exportName`: a node that embeds a note, in both forms
- [ ] 1.5 `test/e2e/media.cjs`: a heading, a bullet, a numbered and a text node, a table cell and a quote with an embed of a note show a link and no `.internal-embed`; a click opens the target; beside an image, the thumbnail and the link; inline code, a code block, a code fence in a quote and a comment show the text as written; an outside address still reaches the renderer as an image; `F2` shows the text as written, and the text and the number of saves do not change

## 2. Change

- [ ] 2.1 `src/domain/media.ts`: `findEmbeds` (all embeds, `kind` may be null); `findMedia` is built on it
- [ ] 2.2 `src/domain/links.ts`: `embedsToLinks`
- [ ] 2.3 `src/ui/parts/node-renderer.ts`: applied after `markComments` and before `autolink`, in both places
- [ ] 2.4 `src/domain/names.ts`: `exportName` goes through `embedsToLinks`
- [ ] 2.5 `docs/design-notes.md` ("Images and videos", the source layout), `docs/verification.md` (what only the real Obsidian can tell), `README.md` and `README.ja.md` (one sentence under "Links")
- [ ] 2.6 Lint, build, structure check, version and privacy checks, unit tests and interaction tests pass

## 3. Finish

- [ ] 3.1 Review against this change, the specs and issue #111 (at most three rounds of review and fix)
- [ ] 3.2 Archive this change
