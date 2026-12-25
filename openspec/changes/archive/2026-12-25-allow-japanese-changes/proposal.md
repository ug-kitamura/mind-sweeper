## Why

The author thinks and reviews fastest in Japanese. Requiring every in-progress change to be written in English slows down the proposal and review step, while the published record that matters to other readers is `openspec/specs/`.

## What Changes

- An in-progress change under `openspec/changes/` may be written in Japanese or in English.
- The specs under `openspec/specs/` stay in English. Spec deltas written in Japanese are translated into English before the change is archived, so that archiving never brings Japanese into `openspec/specs/`.
- `openspec/config.yaml` states this rule so that every openspec artifact is generated with it in view.
- `AGENTS.md` is brought in line.
- Commit messages and pull request titles stay in English (unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `documentation`: the requirement "Language of the documents" allows Japanese for in-progress changes and requires English spec deltas at archive time.

## Impact

- `openspec/config.yaml`, `AGENTS.md`, `openspec/specs/documentation/spec.md`. No code changes.
