# GitHub Folder

A bb sidebar folder of the open GitHub pull requests that need you, in the spirit of Arc's GitHub
live folder. See [PLUGIN_OVERVIEW.md](PLUGIN_OVERVIEW.md) for what it does and
[skills/github-folder/SKILL.md](skills/github-folder/SKILL.md) for the CLI.

## Develop

```sh
npm install --include=dev
npm test
npm run typecheck
bb plugin install .
bb plugin dev
```

## Layout

- `lib/github.ts`: the GraphQL query, parsing, filters and settings. Pure, covered by `test/`.
- `lib/gh.ts`: runs the query once per gh login (`~/.config/gh-*` profiles too) and caches it;
  `viewPr` reads one PR with `gh pr view`, trying each login.
- `lib/pr-context.ts`: one PR's details from `gh pr view`, the agent-only context a thread about
  it starts with, the PR page routes, a two-minute PR cache, and the bb project whose remote is the
  PR's repository. Pure, covered by `test/`.
- `components/PrPage.tsx`: the `pr` nav panel, `/plugins/github-folder/pr/<owner>/<repo>/<n>`.
  The header draws from the folder data, then the description and discussion load independently.
  Small facts are chips from `components/Token.tsx`, following [DESIGN.md](DESIGN.md): under the
  title, the author (opens the profile), change stats (open the changed files), **From** / **Into**
  branch chips (copy the name) and labels in their GitHub colours (open the repo's PRs with that
  label); absent fields are hidden. The repo and number chip copies the PR link.
  The status panel separates the PR's lifecycle and merge state from review and check results,
  and shows the date for merged and closed PRs. Check totals and a short preview of failing jobs
  link through **View checks** to the full results. **View discussion** takes you to review
  threads when changes are requested. If status details fail to load, **Retry status** reloads them.
  Requested reviewers are person chips, and a failing job links to its run when GitHub reports one.
  Review threads show a file chip that opens the thread, diff excerpts and Resolved / Outdated
  badges. The GitHub button opens the full PR. **Ask an agent** is bb's `NewThreadComposer`,
  always open under the header; it starts a thread with the PR context as an `agent-only` input.
  Below it, a GitHub-style tab row marks **Conversation** as this page; **Files changed** opens
  that tab on GitHub.
  `components/ui/icon.tsx` draws the Lucide glyphs bb's icon set lacks. A row hover only warms
  the description cache.
- `components/PrDiscussion.tsx` and `lib/pr-discussion.ts`: a bounded page of recent GitHub
  discussion, including review threads, their excerpts and general comments. **Reply** opens and
  focuses a field below that discussion. Each form posts as the GitHub account named on the button.
  The server verifies that identity and the reply's PR before making one write attempt.
- `GET /pr-image?pr=<url>&asset=<id>` (plugin HTTP route): images attached to a PR live at
  `github.com/user-attachments/assets/<id>` and need a GitHub session, so the card points at this
  route, which redirects to the short-lived signed URL from the PR's rendered `body_html`.
- `lib/contract.ts`: the RPC contract. `folder` is the view both sidebars draw; `updateSettings`,
  `snooze` and `refresh` change it and invalidate the `folder` tag. `prContext` returns a PR's
  details and agent context; `prProject` the matching bb project. `prDiscussion` reads the
  visible discussion; `postPrComment` publishes a comment and invalidates that PR's discussion.
- `server.ts`: settings in `bb.storage.kv`, a background refresh, RPC, `bb github-folder list`.
- `lib/sidebar-anchor.ts`, `components/FolderSection.tsx`: an app overlay that portals the folder
  above bb's own thread list, drawn with that list's row and label classes.

## With thread-tree

bb's own list has no slot for extra sections, so this plugin places its folder above the
`[data-bb-plugin="thread-list"]` element. When the thread-tree list is active that element is
absent, and thread-tree draws the same folder itself from this plugin's `folder` RPC.
If the folder disappears from bb's list after a bb upgrade, check that selector first.
