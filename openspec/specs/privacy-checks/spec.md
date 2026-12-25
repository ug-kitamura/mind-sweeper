# privacy-checks Specification

## Purpose

Keeps personal information and secrets out of the repository with shape rules that need no dictionary: before a commit, on the commit message, and in GitHub Actions.

## Requirements

### Requirement: Shape rules for personal information and secrets
It MUST be verifiable with `npm run check:privacy` that the tracked text files contain none of these shapes: an email address; a home folder path that carries a user name (`C:\Users\<name>`, `/Users/<name>`, `/home/<name>`); a phone number in the Japanese form or the international `+` form; a private key block; a GitHub or AWS token. Email addresses that are no-reply addresses, that use a reserved example domain, or that GitHub's own bots sign with MUST NOT be reported. Home folder paths whose name is a placeholder (such as `<name>`, `user`, `runner`) MUST NOT be reported. Binary files and `package-lock.json` MUST NOT be checked. On failure it MUST print the file, the line number and the rule, and MUST NOT print the matched text in full. The check MUST use no dictionary of personal words, and MUST need nothing but Node and git.

#### Scenario: Nothing found
- **WHEN** `npm run check:privacy` is run on the code of main
- **THEN** it ends successfully

#### Scenario: An email address in a file
- **WHEN** a tracked file contains a personal email address
- **THEN** `npm run check:privacy` fails and prints the file, the line number and the rule

#### Scenario: A no-reply address
- **WHEN** a file contains `noreply@anthropic.com` or an address at `users.noreply.github.com`
- **THEN** it is not reported

#### Scenario: A home folder path
- **WHEN** a file contains a path such as `C:\Users\` followed by a real user name
- **THEN** `npm run check:privacy` fails

### Requirement: Allow an intended match
A line that contains the marker `privacy-check: allow` MUST NOT be reported. There MUST be no other way to exclude a match (no allow list file).

#### Scenario: A marked line
- **WHEN** a line holds a contact address on purpose and ends with a comment `privacy-check: allow`
- **THEN** the check passes, and the exception is visible in the diff

### Requirement: Check before a commit
After `npm install` in a git checkout, git MUST run the shape rules on the staged content before every commit and on every commit message, and MUST stop the commit when something is found. The hooks MUST be installed by `npm install` itself, with no further step and no added dependency. Running `npm install` outside a git checkout MUST NOT fail.

#### Scenario: A staged file with an email address
- **WHEN** a contributor who has run `npm install` commits a file that contains a personal email address
- **THEN** the commit is stopped and the file, line number and rule are printed

#### Scenario: A commit message with an email address
- **WHEN** the commit message contains a personal email address
- **THEN** the commit is stopped

#### Scenario: A co-author trailer with a no-reply address
- **WHEN** the commit message ends with a `Co-Authored-By` line that uses a no-reply address
- **THEN** the commit goes through

### Requirement: Check in GitHub Actions
On every pull request, GitHub Actions MUST run the shape rules on the tracked files, on the messages of the commits that the pull request adds, and on the title and description of the pull request, and the workflow MUST fail when something is found. It MUST run again when the title or description is edited. On every push to main it MUST run the rules on the tracked files. On release tags the file check MUST run, and no release MUST be created if it fails. The check MUST NOT look at commits that are already in main, and MUST NOT look at the author email of commits.

#### Scenario: A pull request description with an email address
- **WHEN** a pull request is opened or edited so that its description contains a personal email address
- **THEN** the privacy workflow fails

#### Scenario: A commit made with the hook skipped
- **WHEN** a pull request holds a commit whose message contains a personal email address
- **THEN** the privacy workflow fails

#### Scenario: Earlier history
- **WHEN** a pull request is opened on top of the existing history
- **THEN** commits that are already in main do not make the workflow fail

### Requirement: Review by an AI assistant
`AGENTS.md` MUST tell AI assistants to review the files, commit messages and pull request texts they are about to publish for personal information that the shape rules cannot find (such as a name in a sentence or in a screenshot). This MUST NOT be enforced by a hook or a workflow, so that contributing needs no AI.

#### Scenario: A contributor without an AI
- **WHEN** a contributor commits and opens a pull request without any AI assistant
- **THEN** only the shape rules apply, and nothing blocks the contribution for lack of an AI
