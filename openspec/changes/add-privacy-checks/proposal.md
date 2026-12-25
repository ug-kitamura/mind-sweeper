## Why

The repository is about to become public, and others may join the development. Personal information has slipped in before (a personal email address as the author of early commits, a real name in pull request descriptions), and nothing checks for it today. GitHub's own push protection only looks for secrets such as API keys; it does not look at email addresses or paths that carry a user name.

A dictionary of personal words (names, addresses) cannot be the answer: putting it in the repository would publish exactly what it is meant to hide, and each contributor would need their own. The check therefore looks only at shapes that apply to everyone.

## What Changes

- Add `npm run check:privacy`, a small script with no dependencies that looks for shapes of personal information and secrets (email addresses, home folder paths with a user name, phone numbers, private keys and common tokens) in the tracked files.
- Run the same rules before every commit (staged files) and on every commit message, through git hooks that `npm install` sets up.
- Run the same rules in GitHub Actions on every pull request (files, the messages of the pull request's commits, the title and description of the pull request) and on every push to main (files). The release workflow runs the file check too.
- Add one working rule to `AGENTS.md`: an AI assistant reviews what it is about to commit or post for personal information. This is a help, not a gate; nobody needs an AI to contribute.
- No dictionary of personal words is used, in the repository or outside it.

## Capabilities

### New Capabilities
- `privacy-checks`: what the shape rules look for, where they run (hooks, GitHub Actions), how an intended match is allowed, and what stays outside the check.

### Modified Capabilities

None.

## Impact

- New: `test/check-privacy.mjs`, `test/install-hooks.mjs`, `.githooks/pre-commit`, `.githooks/commit-msg`, `.github/workflows/privacy.yml`, `test/privacy.test.ts`.
- Changed: `package.json` (`check:privacy`, `prepare`), `.github/workflows/release.yml`, `AGENTS.md`, `docs/design-notes.md`.
- The plugin itself (`main.js`, `styles.css`, `manifest.json`) does not change.
