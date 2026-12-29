# docs-for-beta-3 The docs of milestone 0.4.0 (#281)

The docs describe what works today (owner, 2026-12-25), and are brought up to date after each milestone. Since `0.1.0-beta.2` people on a server work together, and the pages still say that each person sees only their own diagrams, that the server sends no emails and that no page has the accounts of others. The beta of 0.4.0 follows this task.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue docs-for-beta-3 part N from docs/plans/tasks/docs-for-beta-3/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/docs-for-beta-3` | 2026-12-29 |
| Branch | `docs/docs-for-beta-3` from `origin/develop` at `b91fcf40`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#281] summary` | 2026-12-29 |
| Pull request | #1293 (draft; part 5 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #281; part sub-issues #1288 to #1292 (label `part`) | 2026-12-29 |
| Criteria | none is ticked here; WS-03.4 (every feature in the docs) is ticked at 1.0.0 (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `docs/docs-for-beta-3`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#281] merge develop into docs/docs-for-beta-3"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/docs-for-beta-3/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Only docs and their tests change. A fault found in the app goes into Handoff with the steps that show it; the adviser files it.
- Every sentence is checked against the code or a test of today, never against a plan or the changelog alone. The words of buttons and menus are those of `apps/web/src/lib/i18n/`.
- What the docs do not say: a future feature, `planned`, another diagram product, an AI product, the GitHub Pages copy as a way to host.
- Plain words, short sentences, steps as numbered lists; no screenshots; links to the app as `https://shibbir.me/dbtablesketch/app/`. No link to `/download/`.
- A page says who can do a thing (owner, admin, member, guest, the server's admin) and that it needs a server, once, at its beginning.
- A page that moves or splits keeps its address or leaves none behind: look at who links it (`grep -rn` in `docs/wiki`, `website`, `apps/web/src` and `crates`), since the app links to some pages.
- A new page is in its folder's `meta.json`, and its order fits `website/lib/docs/docs-page-order.test.ts`. `llms.txt` lists it by itself: look.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-teams-and-access.md` | opus | #1288 | `working-together/teams.md` and `access.md`: teams, groups, levels, guests, folders, moving a diagram, private embeds |
| 2 | `part-02-live-and-discussions.md` | opus | #1289 | `working-together/live-editing.md` and `discussions.md`, and the pages about saving, versions and code brought up to date |
| 3 | `part-03-accounts-and-email.md` | opus | #1290 | `self-hosting/accounts-and-settings.md` as it is today, with `users.md` and `email.md` |
| 4 | `part-04-sign-on-audit-proxy.md` | opus | #1291 | `self-hosting/single-sign-on.md` and `audit-log.md`, and what a proxy has to let through |
| 5 | `part-05-editor-and-the-whole.md` | opus | #1292 | Templates, PDF, prompts and undo in the editor's pages, one reading of all pages, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 Teams, access and folders
- [ ] Part 2 Live editing and discussions
- [ ] Part 3 Accounts, users and email
- [ ] Part 4 Single sign-on, the audit log and the proxy
- [ ] Part 5 What is new in the editor, and the whole

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/docs-for-beta-3`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): a new folder `working-together/`, between `sharing` and `self-hosting`, has teams, access, live editing and discussions. Reason: these are for people who use a server, not for whoever runs it.
- D3 (2026-12-29, adviser): `self-hosting/accounts-and-settings.md` keeps its address and what an admin meets first; users, email, single sign-on and the audit log get a page each. Reason: each is looked up on its own, and the app links to the page.
- D4 (2026-12-29, adviser): what a person may do at each level stands in one table, on the access page, and other pages link it. Reason: it would differ after the first change else.

## Handoff

- Done: part 1. `working-together/teams.md` and `access.md` are new, in the
  sidebar between Sharing and Self-hosting. `sharing/embeds.md` has private
  diagrams, `sharing/public-link.md` says who can make a diagram public and
  what a private one means now. `index.md` has a row Work with others and links
  to both pages. The first paragraph of `self-hosting/accounts-and-settings.md`
  no longer says that each person sees only their own diagrams.
- What shows it, for the pages' actions (`crates/dbtablesketch-server/`):
  - Roles table: `src/features/teams/route_rules.rs`, `tests/team_roles.rs`,
    `tests/team_route_roles.rs`; making diagrams `tests/team_diagrams.rs`.
  - Levels table: `src/features/access/route_rules.rs`,
    `tests/diagram_route_levels.rs`, `tests/diagram_levels.rs`.
  - Groups and default levels: `tests/user_groups.rs`. Manage access:
    `tests/diagram_grants.rs`, `tests/diagram_access_list.rs`.
  - Invitations and guests: `tests/invitations.rs`,
    `tests/diagram_invitations.rs`, `tests/guests.rs`.
  - Folders: `tests/folders.rs`. Move to: `src/features/diagrams/place.rs`,
    `tests/diagram_moves.rs`.
  - Leaving and deleting: `tests/team_roles.rs`, `tests/team_diagrams.rs`,
    `tests/account_deletion_teams.rs`.
  - Access that changes: `tests/live_access.rs`,
    `apps/web/tests/server/access-lowered.spec.ts`. Private embeds:
    `tests/embed_tokens.rs`, `apps/web/tests/server/private-embed.spec.ts`.
- CI: the checks of the commit this part started from (`d01e76fb`) were still
  running, none had failed. CI on this part's commit is open too: part 2 reads
  both first. No test ran on the laptop. `bun run check` passes format and lint;
  its type check stops at five `./wasm-modules/...` imports of `apps/web`,
  since the WASM is not built in this worktree. The site's own type check
  passes, and so do `links.ts` and `no-em-dash.ts` in `scripts/ci/`.
- Checked by the adviser on every changed page, Status and Handoff; two claims of the table of levels against the route rules
- Left: parts 2 to 5.
- For part 2: add `live-editing` and `discussions` to
  `working-together/meta.json`. The table of levels on `access.md` has the rows
  about discussions, so link `access.md#what-each-level-allows` (D4).
  `access.md#when-access-changes` says what somebody sees who loses access.
- For part 3: `teams.md` names **Accounts by invitation** and **Send
  invitation** without a link, since their pages are not written.
  `accounts-and-settings.md` still says that there is no page for the accounts
  of others and that the server sends no emails.
- For part 4: `teams.md` has the team's audit log in its roles table without a
  link, and says nothing about members from the sign-in provider.
- Decisions: D1 to D4, none new.
- Files: `docs/wiki/working-together/`, `docs/wiki/meta.json`,
  `docs/wiki/index.md`, `docs/wiki/sharing/embeds.md`,
  `docs/wiki/sharing/public-link.md`,
  `docs/wiki/self-hosting/accounts-and-settings.md`.
- Open questions: none. No fault found in the app.
