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
- [x] Part 2 Live editing and discussions
- [x] Part 3 Accounts, users and email
- [ ] Part 4 Single sign-on, the audit log and the proxy
- [ ] Part 5 What is new in the editor, and the whole

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/docs-for-beta-3`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): a new folder `working-together/`, between `sharing` and `self-hosting`, has teams, access, live editing and discussions. Reason: these are for people who use a server, not for whoever runs it.
- D3 (2026-12-29, adviser): `self-hosting/accounts-and-settings.md` keeps its address and what an admin meets first; users, email, single sign-on and the audit log get a page each. Reason: each is looked up on its own, and the app links to the page.
- D4 (2026-12-29, adviser): what a person may do at each level stands in one table, on the access page, and other pages link it. Reason: it would differ after the first change else.

## Handoff

- Done: parts 1 to 3. Part 3 wrote `self-hosting/users.md` and `email.md`, both
  in the sidebar after `accounts-and-settings.md`, which is up to date: the three
  ways in, Accounts by invitation, one's own account, a forgotten password, the
  dashboard with its places, and every instance setting. The table was compared by
  hand with `INSTANCE_SETTINGS` in `features/instance/settings.rs` and with the
  page: seven settings, then the sections Email, Single sign-on and Updates.
- Beside them: `configuration.md` links the pages and says Star on GitHub;
  `backup-and-upgrade.md` said that everything is in the database, and now names
  `secret.key`, which a PostgreSQL dump does not have; `https-and-proxy.md` says
  that links in emails need the public address; `docker.md`, `teams.md` and
  `discussions.md` link the new pages.
- What shows it (`crates/dbtablesketch-server/tests/` unless named):
  - Users: `instance_invitations.rs`, `user_suspension.rs`, `instance_admins.rs`,
    `account_deletion_by_admin.rs`, `account_deletion_teams.rs`, and the
    `users-*` specs in `apps/web/tests/server/`.
  - Email: `email_settings.rs`, `email_queue.rs`, `invitation_mails.rs`,
    `password_reset.rs`, `email_confirmation.rs`, `notifications.rs`; every kind
    of mail in `src/features/email/mail_text.rs`, the limits in
    `invitations/mail_limits.rs`, `password_reset/requests.rs` and
    `email_confirmation/mail_limit.rs`.
- CI: `187e1a78` had no failure when this part pushed; `wasm` and one CodeQL
  analysis ran and the website and app jobs had not started, and the push cancels
  them. CI on this part's commit is open: part 4 reads it first. Not run yet:
  `configuration-page.test.ts` and `docs-page-order.test.ts` with the changed
  pages. Passed here: format, lint, the site's type check, `links.ts` and
  `no-em-dash.ts`. The type check of `apps/web` was not run (no WASM here).
- Checked by the adviser on the commit `99ce77a1`: the pages on accounts, users and email agree with the limits, link lifetimes, retries and names of buttons in the server and the app.
- Left: parts 4 and 5.
- For part 4:
  - `accounts-and-settings.md` names **Single sign-on** (below the table of
    settings), **Keep log for days** and "a sign-in provider" (end of Updates)
    without links: add them. Its Signing in says 30 days, which is not so after
    signing in at the provider, and Your account leaves out connecting to it and
    accounts without a password.
  - `email.md` has the notice about connecting a provider, but not that Forgot
    password sends an account without a password a mail that names the provider in
    place of a link (`NoPasswordMail`). Its section The secret key speaks of the
    mail server's password; the provider's client secret is encrypted with it too.
  - `configuration.md` links email from `DBTABLESKETCH_SMTP_HOST`: do the same
    for `DBTABLESKETCH_SSO_ISSUER`.
  - From part 2: `live-editing.md#live-editing-is-not-available` says that a proxy
    often does not let the live connection through, without a link: add one to what
    a proxy has to pass (WebSocket on `/api/diagrams/<id>/live`). `teams.md` has
    the team's audit log in its roles table without a link, and says nothing about
    members from the sign-in provider.
- For the adviser, wordings in the app:
  - `adminCannotDeleteAccount` in `en.ts` says "The instance admin cannot delete
    their account.", but only the last admin sees it, and another admin can delete
    theirs. The menu under Users says it right: "You are the last admin. Make
    somebody else an admin first."
  - From part 2: the notice "Others see your changes after a reload."
    (`live-messages.ts`, `unavailable`) is not what happens when only this person
    has no live connection: others who are live see the save at once, and this
    person sees theirs only after a reload (`live-unavailable.spec.ts`).
- Decisions: D1 to D4, none new.
- Files: `docs/wiki/self-hosting/`, `docs/wiki/working-together/teams.md`,
  `docs/wiki/working-together/discussions.md`.
- Open questions: none.
