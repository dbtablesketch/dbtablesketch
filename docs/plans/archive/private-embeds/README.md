# private-embeds Embeds of private diagrams (#242)

Server mode only (decision D24). A diagram that is not public can stand in another site's page, for people who have access to it: the frame opens a small window on the instance, where the session cookie works, and that window hands it a token that reads this one diagram for 8 hours. It covers SH-05 in `docs/plans/acceptance/05-sharing-teams.md`. The embed of a public diagram (SH-03) stays as it is.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue private-embeds part N from docs/plans/archive/private-embeds/README.md.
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
| Worktree | `worktrees/private-embeds` | 2026-12-27 |
| Branch | `feat/private-embeds` from `origin/develop` at `8b836716`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#242] summary` | 2026-12-27 |
| Pull request | #1188 (draft; part 3 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #242 (SH-05); part sub-issues #1185 to #1187 (label `part`) | 2026-12-27 |
| Criteria | SH-05.1 to SH-05.6 (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/private-embeds`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#242] merge develop into feat/private-embeds"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/private-embeds/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The session cookie stays `SameSite=Lax`, and no page but those below `/embed/` can be framed by another site.
- A token is a secret: it is in no address, log line, error, `Debug` output or storage of the browser, and the database has only its SHA-256 hash.
- The embed of a public diagram never asks about a session (SH-03.5): its page and its requests do not change.
- Nothing tells somebody without access whether a diagram exists: the page is the same for every id, and the API answers the 404 `not_found` of an unknown id, byte for byte.
- Every new route below a diagram has its row in `ROUTE_RULES` and its example request in the tests of the table.
- SQL exists for SQLite and PostgreSQL; a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. Time comes from the `Clock` port, never from the system or the database.
- The design preview gets the signed-out embed and the connecting window before the pages, for the owner's look. The preview of the canvas (`/d/online-shop`) stays as it is, but for its Embed dialog in part 3.
- Another task may run beside this one. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- No assertion message of a test prints an id or a token from a variable (CodeQL refuses it).
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-tokens-on-the-server.md` | opus | #1185 | Making a token, reading one diagram with it, and the headers of the new pages (SH-05.2, SH-05.4 to SH-05.6 on the server) |
| 2 | `part-02-the-frame-and-the-window.md` | opus | #1186 | The preview, then `/embed/d/<id>` and `/connect-embed` (SH-05.3, SH-05.4, SH-05.6 on the page) |
| 3 | `part-03-share-a-private-embed.md` | opus | #1187 | Share > Embed for a private diagram, the changelog, and the pull request ready (SH-05.1) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 Tokens on the server (2026-12-28; its tests have not run yet, CI on the commit was open)
- [x] Part 2 The frame and the window (2026-12-28; its tests have not run yet, CI on the commit was open)
- [x] Part 3 Share a private embed (2026-12-28; `gh pr ready` runs once every check on its commit has passed)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/private-embeds`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the frame keeps the token only in memory, so a page that is loaded again asks to sign in again, which is one click while the session works. Reason: a frame of another site has its storage blocked or partitioned, and a stored token would outlive the page.
- D3 (2026-12-27, adviser): a token's use does not renew its session. Reason: a page left open in a dashboard would keep somebody signed in for ever.
- D4 (2026-12-27, adviser): a private diagram has an embed of the canvas only; its docs embed goes on saying that it is not shared (DC-06.4, SH-05.1).
- D5 (2026-12-27, adviser): everybody who can open a private diagram finds its embed in Share, not only who manages access. Reason: the snippet gives nobody a right, and row A1 is what a token needs.
- D6 (2026-12-28, part 1): a token is 64 lowercase hex characters, made and hashed by the functions of the session and invitation tokens. Reason: it needs no second way of writing random bytes as text; `ShareId` is 16 bytes and stays as it is.
- D7 (2026-12-28, part 2): the frame closes the window once it has the token, and the window closes itself a second after its message. Reason: a window that closed first could leave the message without the sender the frame checks.
- D8 (2026-12-28, part 2): the frame reads the diagram without cookies and with `cache: "no-store"`. Reason: the token alone says who asks, and the browser keeps no copy of a private diagram.
- D9 (2026-12-28, part 3): the dialog's preview of a private diagram is the embed itself, which asks to sign in there too, also for the person who is signed in. Reason: it is what a viewer meets first, one click shows the diagram, and a preview that skipped it would need a second way to read the diagram.
- D10 (2026-12-28, part 3): in the Share menu the reason stands right below Copy link and Copy as Markdown, above Embed, and names what they copy. Reason: below Embed it would seem to speak of Embed too.

## Handoff

- Done: part 3, Share > Embed of a private diagram, on top of parts 1 and 2. The plan's three parts are built.
  - The menu: Embed works while the diagram is private, for everybody who can open it. Copy link and Copy as Markdown stay disabled with "Make the diagram public to copy its link or Markdown.", or for somebody who does not manage access "A private diagram has no link to copy. Somebody who manages its access can make it public."
  - The dialog of a private diagram: "Private embed, for people with access", one sentence, the preview and the HTML with `/embed/d/<diagram id>`; no Docs. A public one is as it was. Docs chosen while the diagram was public does not carry over to a private one.
  - SH-02.1 and DC-06.4 are reworded to what the menu does now; their ticks are left to the adviser. The changelog has its line.
- For the owner, on the canvas preview (`/d/online-shop?show=sharing`): the diagram starts private there, so Share > Embed now opens the private dialog, whose preview shows "Sign in to see this diagram." (the signed-out state of `/design-preview/private-embed`; no window opens). After Public in Manage access it is the dialog of before.
- Checked here: `bun run check` passes whole. The menu and the dialog were looked at in both themes, the dialog also 360 wide. No Rust changed.
- CI on part 2's commit (`6684c4f9`): all 62 checks passed, the first full run for the tests of parts 1 and 2, so nothing was mended.
- Size: all JavaScript was at 986,881 of 990,000 bytes with part 2; the budgets stay as they are.
- Tests that had not run when this was written: `tests/server/sharing-private-embed.spec.ts` and `tests/e2e/sharing-private-embed.spec.ts` (both new), and the changed steps in `embed-pages.ts`, `manage-access-pages.ts` and `docs-public.spec.ts`. Read the check runs of the head commit.
- Left: nothing in the plan; for the adviser, check the head commit, merge, tick SH-05.1 to SH-05.6 and fold.
- Decisions: D1 to D10.
- Files: in `apps/web/`, `src/lib/features/sharing/` (`share-menu.svelte`, `embed-dialog.svelte`, `share-link.ts`), `src/lib/i18n/share-messages.ts` and `people-messages.ts`, `src/lib/features/design-preview/preview-editor.svelte`, `src/lib/features/shell/diagram-editor.svelte`, `tests/server/embedding-site.ts` (`startSiteWithHtml`).
- Open questions: none.
