## Context

The owner asked for a pre-commit check for personal information, with two conditions: no dictionary of personal words in GitHub, and it must work when other people join. The owner also said the shape rules may be simple, agreed to run them both before commits and in GitHub Actions, and agreed to have no dictionary at all.

What was looked up before the design (2026-12-25): GitHub's push protection and secret scanning are free and on by default for public repositories but cover only secrets; custom patterns need a paid plan. Git hooks run only on the developer's machine and can be skipped (`--no-verify`) or never installed, so the sources recommend combining hooks with a check on pull requests. Of eight popular Obsidian plugins, two have hooks (lint and tests), and none has a scan for secrets or personal information.

## Goals / Non-Goals

**Goals:**
- One set of rules, one script, three places: before a commit, on the commit message, in GitHub Actions.
- Works for every contributor with nothing but Node and git; no AI, no extra tool to install.
- The gate that cannot be skipped is GitHub Actions; the hooks are the early warning that stops a leak before it leaves the machine.

**Non-Goals:**
- Finding names, addresses or anything else that has no fixed shape. No dictionary is kept anywhere.
- Text inside images.
- Checking the author email of commits. GitHub's account settings ("Keep my email addresses private", "Block command line pushes that expose my email") cover it for whoever turns them on, and a contributor may choose to commit under a real address.
- Scanning the existing history. The three earliest commits carry a personal author email; the owner decided to keep the history as it is.
- Replacing GitHub's push protection. The few secret shapes here are only a convenience for catching them before the push.

## Decisions

- **A small script of our own instead of gitleaks or a hook manager.** gitleaks is a separate binary that every contributor would have to install, and its default rules cover secrets, not personal information. The repository already has checks of this form (`check:licenses`, `check:structure`), so one more Node script needs nothing new. The hooks are plain files in `.githooks/`, switched on by `git config core.hooksPath .githooks` from the `prepare` script, so no dependency such as husky is added.
- **Shapes only.** Email addresses (except no-reply addresses, reserved example domains, and the addresses that GitHub's own bots sign with), home folder paths that carry a user name (`C:\Users\<name>`, `/Users/<name>`, `/home/<name>`, except placeholder names), phone numbers in the Japanese and the international `+` form, private key blocks, and GitHub and AWS tokens.
- **Allowing an intended match.** A line that contains `privacy-check: allow` is skipped. It is visible in the diff, so a reviewer sees every exception. There is no separate allow list file.
- **Which files.** Tracked text files. Binary files (a NUL byte in the first bytes) and `package-lock.json` are skipped.
- **The commit message and the pull request text use the same rules.** The `commit-msg` hook checks the message locally. GitHub Actions checks the messages of the commits that the pull request adds (so a skipped hook is still caught, though after the push) and the title and description of the pull request. The pull request's real leak in the past was in the description, which no git hook can see.
- **A separate, light workflow (`privacy.yml`).** It also runs when the pull request's title or description is edited; putting it into `test.yml` would rerun the whole test suite on every edit. It needs no `npm ci`.
- **The AI review is a rule in `AGENTS.md`, not a hook.** Enforcing it would shut out contributors without an AI. It covers what shapes cannot (a name in a sentence, a screenshot).

## Risks / Trade-offs

- A check in GitHub Actions runs after the push. On a public repository that means the leak is already visible; the check makes sure it is noticed, the hook is what prevents it. → Both are kept; the limits are written in `docs/design-notes.md`.
- False positives (a version string or file name that looks like an email address, a number that looks like a phone number). → Rules are kept narrow; the allow marker is the way out.
- Hooks are installed only when `npm install` runs in a git checkout. → GitHub Actions is the gate.
