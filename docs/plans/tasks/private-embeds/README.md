# private-embeds Embeds of private diagrams (#242)

Server mode only (decision D24). A diagram that is not public can stand in another site's page, for people who have access to it: the frame opens a small window on the instance, where the session cookie works, and that window hands it a token that reads this one diagram for 8 hours. It covers SH-05 in `docs/plans/acceptance/05-sharing-teams.md`. The embed of a public diagram (SH-03) stays as it is.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue private-embeds part N from docs/plans/tasks/private-embeds/README.md.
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
- [ ] Part 2 The frame and the window
- [ ] Part 3 Share a private embed

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/private-embeds`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the frame keeps the token only in memory, so a page that is loaded again asks to sign in again, which is one click while the session works. Reason: a frame of another site has its storage blocked or partitioned, and a stored token would outlive the page.
- D3 (2026-12-27, adviser): a token's use does not renew its session. Reason: a page left open in a dashboard would keep somebody signed in for ever.
- D4 (2026-12-27, adviser): a private diagram has an embed of the canvas only; its docs embed goes on saying that it is not shared (DC-06.4, SH-05.1).
- D5 (2026-12-27, adviser): everybody who can open a private diagram finds its embed in Share, not only who manages access. Reason: the snippet gives nobody a right, and row A1 is what a token needs.
- D6 (2026-12-28, part 1): a token is 64 lowercase hex characters, made and hashed by the functions of the session and invitation tokens. Reason: it needs no second way of writing random bytes as text; `ShareId` is 16 bytes and stays as it is.

## Handoff

- Done: part 1, the server.
  - `POST /api/diagrams/{diagram_id}/embed-tokens` (session cookie, no body): 201 `{ "token", "expires_at" }`, `Cache-Control: no-store`; 401 `unauthenticated`, 404 `not_found`.
  - `GET /api/embedded-diagrams/{diagram_id}` with `Authorization: Bearer <token>`: `{ "revision", "updated_at", "document" }` as `GET /api/shared/{share_id}`, `ETag: W/"<revision>"`, 304 to `If-None-Match`, `Cache-Control: private, no-cache`. 401 `unauthenticated`: show "Sign in to see this diagram." again. 404 `not_found`: show "You do not have access to this diagram."
  - `/embed/d/<id>` and `/connect-embed` needed no code: the headers and the redirect to `/login?next=` follow from the path. Tests hold both.
- Checked here: `cargo fmt --check`, `cargo check` and `cargo clippy --all-targets -D warnings` pass. `bun run check` passes formatting, eslint and every type check but that of `apps/web`, which stops at four missing `./wasm-modules/...` files: they are generated and not built in this worktree.
- Tests that have not run yet: all of `tests/embed_tokens.rs` (new), the unit tests in `embed_token.rs`, and the changed ones in `shared_page_headers.rs`, `share_id_log.rs`, `diagram_batches.rs`, `guards.rs` and those over `ROUTE_RULES` (`diagram_route_levels.rs`, `guests.rs`, `audit_events_of_diagrams.rs`). CI on part 1's commit is open.
- CI on the commit part 1 started from (`85d7913f`, only documents) was still queued or running, with no failure so far.
- Checked by the adviser on Part 1 is checked from its Status, Handoff and commit; none of its tests had run when part 2 began.
- Left: parts 2 and 3. No changelog line yet: nobody notices the server's half alone, part 3 writes it.
- For part 2: first read the check runs of part 1's commit and fix what failed there, in a commit of its own. Build the WASM modules before `bun run check`.
- Decisions: D1 to D6.
- Files: `crates/dbtablesketch-server/src/features/embeds/`, `src/infrastructure/db/embed_token_sql.rs` with `sqlite/embed_tokens.rs` and `postgres/embed_tokens.rs`, `tests/embed_tokens.rs`, `tests/common/embed_requests.rs`, `tests/common/signed_in_routes.rs` (the list moved out of `guards.rs`), `docs/plans/06-data-model.md`.
- Open questions: none.
