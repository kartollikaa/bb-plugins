---
name: github-folder
description: List the open GitHub pull requests that need the user (review requests, their PRs with changes requested, failing checks, conflicts or ready to merge) with `bb github-folder list`. Use when asked what PRs need attention or what to review next.
---

# GitHub Folder

The GitHub Folder plugin shows a folder of open pull requests that need the user at the top of
the bb sidebar. The same list is available from a terminal:

```sh
bb github-folder list [--json]
```

Text output is one line per PR, most urgent first: the reasons, `owner/repo#number`, and the
title. Snoozed PRs are counted on the last line. `--json` returns `{ items, snoozed, accounts,
error, fetchedAt }`; each item has `pr` (`url`, `number`, `title`, `repo`, `owner`, `author`,
`isDraft`, `updatedAt`, `review`, `ci`, `conflicts`, `sources`) and `attention`, the reasons:
`review`, `changes_requested`, `ci_failed`, `conflicts`, `ready`, `assigned`, `mentioned`. An
empty `attention` means one of the user's PRs listed because the folder shows all of them.

Clicking a row opens the PR's description, status and recent discussions with inline diff
excerpts. The header under the title lists the author, file and line counts, **From** / **Into**
branch chips and the PR's GitHub labels, hiding whatever the PR lacks. Bordered chips are
clickable: the author and reviewers open their GitHub profiles, the counts open the changed files,
a branch chip copies its name, a label opens the repo's PRs with that label, and a review thread's
file chip opens it on GitHub. The status panel shows the PR's lifecycle or merge state, review requests, and check
totals with a short preview of failing jobs. **View checks** opens the full results on GitHub.
**View discussion** jumps to review threads when changes are requested. Use **Retry status** if
status details fail to load. Use the GitHub link for the full diff and older discussion. **Reply**
opens and focuses a field below that discussion. **Comment on PR** adds a general comment. Both
post as the account named on **Post as @…**.
A GitHub-style tab row under the composer has **Files changed**, which opens that tab on GitHub
in the browser. The **Ask an agent** composer is always open under the header. The new thread receives the PR's title, URL,
status, branch and description in an agent-only input starting with `[github-folder]`.

The command refreshes from GitHub first. It reads every `gh` login on the bb server machine;
when it reports it can't reach GitHub, check `gh auth status` there.

What the folder lists (sources, drafts, organizations, snoozes) is set by the user from the
customize button in the folder header. The CLI follows those settings; there is no command to
change them.
