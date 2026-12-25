## Context

`openspec archive` copies the spec deltas of a change into `openspec/specs/` as they are. If the deltas are in Japanese, the specs become partly Japanese.

## Decisions

- **Translate the deltas, then archive.** Before running `openspec archive`, the files under `specs/` of the change are rewritten in English (requirement names, bodies and scenarios), and `validate --strict` is run again. The archive command then writes English into `openspec/specs/`.
- **The proposal, design and task list may stay in Japanese in the archive.** They are a record of how the change was made, and the existing rule already says archived changes stay as they were written.
- **Requirement names.** A delta that modifies or removes an existing requirement uses the English name of that requirement from the start, because the name must match the spec. Only the body may be Japanese while the change is in progress.
- **Where the rule lives.** The `context` of `openspec/config.yaml` (shown to the AI for every artifact), a per-artifact rule for `specs`, the spec `documentation`, and one line in `AGENTS.md`.

## Risks / Trade-offs

- A translation step at archive time can change meaning. → The translated deltas are validated with `--strict` and reviewed in the pull request diff of `openspec/specs/`.
