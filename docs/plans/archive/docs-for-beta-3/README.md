# docs-for-beta-3 The docs of milestone 0.4.0 (#281)

The docs describe what works today (owner, 2026-12-25), and are brought up to date after each milestone. Since `0.1.0-beta.2` people on a server work together, and the pages still say that each person sees only their own diagrams, that the server sends no emails and that no page has the accounts of others. The beta of 0.4.0 follows this task.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue docs-for-beta-3 part N from docs/plans/archive/docs-for-beta-3/README.md.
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
- [x] Part 2 Live editing and discussions
- [x] Part 3 Accounts, users and email
- [x] Part 4 Single sign-on, the audit log and the proxy
- [x] Part 5 What is new in the editor, and the whole

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/docs-for-beta-3`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): a new folder `working-together/`, between `sharing` and `self-hosting`, has teams, access, live editing and discussions. Reason: these are for people who use a server, not for whoever runs it.
- D3 (2026-12-29, adviser): `self-hosting/accounts-and-settings.md` keeps its address and what an admin meets first; users, email, single sign-on and the audit log get a page each. Reason: each is looked up on its own, and the app links to the page.
- D4 (2026-12-29, adviser): what a person may do at each level stands in one table, on the access page, and other pages link it. Reason: it would differ after the first change else.

## Handoff

- Done: parts 1 to 5. Part 5 read all 40 pages of `docs/wiki/` and corrected these:
  - `editor/export.md` has PDF; `editor/saving.md` has Start from a template, and
    `index.md` and `getting-started.md` link it.
  - `getting-started.md` has Work together, and names Users and Email among the
    next steps of a new server.
  - `editor/canvas.md`: the right panel has Discussions on a server.
    `editor/selecting-and-editing.md`: Shift-click on a column.
    `editor/links-and-tools.md`: the cards of the tools.
  - `self-hosting/audit-log.md`: public links that were replaced (the adviser's
    note). `self-hosting/users.md`: which teams the page names.
    `self-hosting/https-and-proxy.md`: the new notice.
  - The other pages needed no change.
- Two wordings of the app, in a commit of their own, with their tests, two lines in
  `CHANGELOG.md`, and the texts of AC-02.5 and RT-07.7 (both stay ticked):
  `adminCannotDeleteAccount` in `en.ts` and `unavailable` in `live-messages.ts`.
- How it was checked: every bold word of the pages was searched in the app's texts by
  a script, and those it did not find were looked at by hand; templates and PDF were
  read in the code and against TP-01 and EX-15. Every page of `working-together/` and
  `self-hosting/` is linked from another one.
- After #1285 was merged (`8dd62d14`), develop was merged in and
  `editor/links-and-tools.md` has AI prompts, the version and the JSON Schema of the
  patch format and `agents.md`; `editor/import.md` has A list of changes. Checked
  against `ai-prompts-page.svelte`, `patch-input.ts`, `link-changes.ts` and
  `editor-patch-import.test.ts`.
- Passed here: format, lint, the type checks but for `apps/web` (its five errors are
  the WASM modules, not built here), `links.ts` and `no-em-dash.ts`. Only CI runs the
  tests: `live-unavailable.spec.ts`, `account-deletion.spec.ts`,
  `account-client.test.ts` and the site's own.
- CI on the head commit: part 5 waits for it, and then runs `gh pr ready`.
- For the adviser: somebody who can only view or comment gets no notice without a live
  connection (`live-saving.svelte.ts`, `canChange`), though what it says now is true
  for them too. Whether to show it to them is open; nothing was changed.
- Left: nothing in this plan.
- Decisions: D1 to D4, none new.
- Files: `docs/wiki/`, `apps/web/src/lib/i18n/en.ts` and `live-messages.ts`, their
  tests, `CHANGELOG.md`, `docs/plans/acceptance/`.
- Open questions: none.
