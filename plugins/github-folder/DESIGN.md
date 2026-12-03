# Pull request page: design statement

The pull request page (`components/PrPage.tsx`, `PrStatus.tsx`, `PrDiscussion.tsx`) shows one PR
inside bb. This statement fixes how its small information elements look and behave, and where the
agent composer lives. Code that changes the page follows it; a change that breaks it updates it in
the same commit.

## Problem

Metadata reads as one grey layer. Author, branches, labels, file paths and thread states all use
muted text or the same grey chip, so the eye can't tell kinds apart and can't tell what is
clickable. Actions such as Reply, "Earlier replies on GitHub" and "Full discussion on GitHub" are
small underline-on-hover text. The agent composer hides behind an "Ask an agent" toggle.

## Principles

1. **Every kind of fact has its own token.** A token is a compact pill with an icon or marker that
   names its kind: person, branch, label, diff size, file location, state. Kind is visible without
   reading the text.
2. **A token looks clickable exactly when it is.** Interactive tokens have a border, a hover fill, a
   pointer cursor, a focus ring and a tooltip naming the action. Static badges have a tinted fill
   and no border. Inside a list or prose, a link is underlined and ends in ↗; nothing else is
   clickable text.
3. **Interaction follows the next useful step**, not uniformity. A token gets an action only when
   the action is obvious from its kind and saves a trip to GitHub (see the inventory).
4. **Colour carries meaning, never decoration.** Status tones come from the one `styles` map in
   `PrStatus.tsx`; label colours come from GitHub; everything else stays neutral. Text on any tint
   meets WCAG AA in both themes.
5. **The agent composer is always open.** It sits under the header for the life of the page, with
   no toggle and no layout jump while the project loads.

## Token kinds

| Kind | Look | Action |
|---|---|---|
| Person | initials disc + login; "you" when it is the viewer | open the profile on GitHub |
| Branch | `GitBranch` icon, role word (From / Into), mono name; head uses the accent tint | copy the name, confirm with "Copied" |
| Label | GitHub colour dot, tint from the same colour, name | open the repo's PRs filtered by the label |
| Diff size | file count, `+N` green, `−N` red, five-segment bar | open the Files tab on GitHub |
| File location | `FileCode` icon, mono `path:line` | open the thread on GitHub |
| State badge | tone tint, icon, word: Resolved, Outdated, Draft | none |

All tokens share one height and text size, so a row of mixed kinds aligns. A long branch, path or
label wraps inside its token; it never truncates the only copy of the value.

## Page elements

- **Header bar.** Repo and number become a token that copies the PR link. "GitHub ↗" becomes a
  secondary button. The "Ask an agent" toggle is removed.
- **Meta block.** Person token for the author, diff-size token, branch pair with the arrow, label
  row. Order and grouping stay as they are.
- **Agent composer.** Directly under the meta block, full width, labelled "Ask an agent". While the
  project resolves it keeps its height.
- **Section tabs.** Under the composer, a GitHub-style tab row: **Conversation** is this page and
  stays selected; **Files changed**, with the file count and ↗, opens that tab on GitHub.
- **Status card.** Unchanged structure. Requested reviewers render as person tokens, and the viewer's
  own request is highlighted. Each failing check name links to its run when GitHub returns a URL.
  Teams have no profile page here, so a team reviewer is a static token.
- **Discussion.** The thread header uses a file-location token and state badges. Comment authors use
  person tokens. Reply, earlier replies and full discussion become ghost buttons with icons.
- **Comment composer.** "Post as @viewer" names the GitHub account. Reply opens and focuses a field
  beneath the selected review thread. Cancel closes the field, keeps the draft and returns focus to Reply.

## Data the page needs

- Label colour (`labels { name color }`).
- A details URL for each failing check.
- Everything else is already fetched.

## Out of scope

The sidebar folder rows (`FolderSection.tsx`) keep their compact one-line form.
