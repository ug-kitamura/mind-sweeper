## Why

Obsidian Community's automated review of release 0.1.2 failed with one error, and the release was removed from the directory listing (issue #55): "Uses Obsidian APIs newer than the declared minAppVersion" (`obsidianmd/no-unsupported-api`) at `src/obsidian/settings-tab.ts:132`. The line calls `SettingTab.update()` (since Obsidian 1.13.0) while `minAppVersion` is 1.8.7. It only runs on Obsidian 1.13 or later, because only those versions call `setControlValue()`, but the review cannot tell that.

## What Changes

- The call of `update()` is guarded with `requireApiVersion("1.13.0")`, the way the review's rule accepts. Nothing changes for users, and `minAppVersion` stays 1.8.7.
- The spec says how an API newer than `minAppVersion` is to be used: behind `requireApiVersion()`.
- Released as 0.1.3, branched from tag `0.1.2`, so that the unreleased work on `main` is not released with it.

## Impact

- Spec `distribution`: requirement "APIs newer than the minimum Obsidian version" is added.
- Code: `src/obsidian/settings-tab.ts` (one line).
- Documents: `docs/backlog.md`, `docs/design-notes.md`.
- Tests: the stand-in for Obsidian (`test/obsidian-mock.ts`) gets `requireApiVersion` (it answers false). No test is added; the call cannot be reached in the test harness, and the local lint does not report the line. The fix is checked with "Review branch" of the community dashboard.
