# proposals-server Proposals on the server (#184)

Task A5 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D30). After it a program with a `read_write` token sends a change to a diagram, and a signed-in person applies, declines, reopens or deletes it through `/api`. The panel that shows it is the next task, `proposals-panel`, and no beta is released between the two.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue proposals-server part N from docs/plans/tasks/proposals-server/README.md.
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
| Worktree | `worktrees/proposals-server` | 2026-12-29 |
| Branch | `feat/proposals-server` from `origin/develop` at `b5cc8a33`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#184] summary` | 2026-12-29 |
| Pull request | #1381 (draft; part 8 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #184 (PR-01), with #211 (AP-07), #187 (PR-04), #188 (PR-05), #189 (PR-06), #190 (PR-07), #159 (VH-07), and what waited in #205 (AP-01), #213 (AP-09), #214 (AP-10) and AP-11; part sub-issues #1373 to #1380 (label `part`) | 2026-12-29 |
| Criteria | AP-07.1 to AP-07.6, PR-01.1 to PR-01.5, PR-04.1, PR-04.2, PR-04.5 to PR-04.7, PR-05.1, PR-05.3, PR-05.4, PR-06.1 to PR-06.3, PR-07.1, PR-07.5, VH-07.1 and VH-07.2; and what waited for the routes T5 and T6: AP-01.3, AP-01.4, AP-09.1, AP-10.1 and AP-11.3. PR-07.2 is tested here and ticked after `mcp-server`; the server's half of PR-05.2 is tested here and ticked after `proposals-panel` (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/proposals-server`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#184] merge develop into feat/proposals-server"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/proposals-server/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A route of `/v1` has its line in `V1_ROUTE_RULES`, a route of `/api` below a diagram its line in `ROUTE_RULES`, both with their audit kinds (none here, D30), and `openapi/v1.json` describes the first kind. The Handoffs in `docs/plans/archive/` of `api-tokens`, `api-reading` and `api-creating` say what a new Rust test has to know.
- The core judges a patch: `patch.review` runs it, gives the ids, the lists and the `digest`. Nothing of that is written a second time on the server.
- No page, no text for users and no changelog line says that proposals can be seen in the app: that is `proposals-panel`'s. `docs/wiki/` stays as it is.
- No title, message, reason or patch is in a log line, at `trace` either, and no answer of `/v1` holds a person's name.
- A new Rust test file is named in `scripts/ci/server-tests-on-both-databases.ts`. A migration takes the next free number when it is merged, so look at develop again before the last part.
- Another task runs beside this one in the editor: leave `features/shell/`, `features/canvas-ui/`, `features/change-review/` and `features/agent-tools/` of the app alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-stored-proposals.md` | opus | #1373 | The table in both databases, its port with the states and the expiry (PR-06.1 to PR-06.3's storage half), and a digest that both cores share |
| 2 | `part-02-a-patch-tried.md` | opus | #1374 | One function that turns a sent patch into what is stored, or says why not (PR-01.2, PR-01.3) |
| 3 | `part-03-sent-through-the-api.md` | opus | #1375 | `POST /v1/diagrams/{diagram_id}/proposals` and `GET /v1/proposals/{proposal_id}` (AP-07.1 to AP-07.5, PR-01.4, AP-10.1's row T6) |
| 4 | `part-04-read-and-decided.md` | opus | #1376 | The routes of `/api` but Apply, for every level (PR-04.5, PR-04.6's and PR-04.7's half without Apply, PR-06, PR-07.1) |
| 5 | `part-05-applied.md` | opus | #1377 | `POST .../apply`: one transaction for the version, the batch and the state (PR-04.1, PR-04.2, PR-04.7, VH-07.1, VH-07.2) |
| 6 | `part-06-changed-meanwhile.md` | opus | #1378 | Newer documents, labels and digests on real cases (PR-05.1, PR-05.3, PR-05.4, PR-04.6, the server's half of PR-05.2) |
| 7 | `part-07-told-and-hidden.md` | opus | #1379 | The live message, and that a proposal shows nowhere else (PR-01.1, PR-01.5, PR-07.2, PR-07.5) |
| 8 | `part-08-whole-and-ready.md` | opus | #1380 | AP-07.6's example from end to end, the criteria that waited, the texts, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 Where proposals are kept (2026-12-30)
- [x] Part 2 A patch tried on a copy (2026-12-30)
- [ ] Part 3 Sent and read through /v1
- [ ] Part 4 Read, declined, reopened, deleted
- [ ] Part 5 Applied, with its version
- [ ] Part 6 A diagram that changed meanwhile
- [ ] Part 7 Told to the right people only
- [ ] Part 8 The whole way, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/proposals-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the server has no route for a review: `GET /api/diagrams/{diagram_id}/proposals/{proposal_id}` answers the stored operations and `first_changes`, and the browser's own core makes the review from them, as it does for a link. The server makes one only when a proposal is sent and when it is applied. Reason: the review follows a live diagram, which the browser has and would have to ask for at each change.
- D3 (2026-12-29, adviser): applying goes through the open live diagram, under the same lock and in the same order as every batch. Reason: the digest is compared with exactly the revision the batch lands on, and everybody who has the diagram open is told in order.
- D4 (2026-12-29, adviser): the version, the batch and the proposal's new state are written by one call of the batch port, which takes them along with the batch. Reason: PR-04.1 wants one transaction, on two databases, and a second port with the same statements would drift.
- D5 (2026-12-29, adviser): an apply that would change nothing answers 409 `no_changes`, the code sending has for it. Reason: PR-04.6 needs an answer of its own beside `proposal_does_not_fit`.
- D6 (2026-12-29, adviser): a proposal's `table.add` may carry `records` (the open question of `patch-contract-and-prompts`): they are part of a new object, which the review lists whole and the digest covers. D30's rule is about rows that are there. Part 2 checks that they are in `added` and in the digest, and hands to `proposals-panel` that the review has to say how many there are.
- D7 (2026-12-29, adviser): the live message `proposal` (`docs/plans/09-core-interface.md`) is built here, with the writes that cause it; PR-02.2 stays `proposals-panel`'s.
- D8 (2026-12-30, part 1): the table has four columns more than the plan had, `added_count`, `changed_count`, `removed_count` and `layout_count`. Reason: AP-07.4 answers the counts as sent, `first_changes` does not have the layout, and reading them must not read megabytes.
- D9 (2026-12-30, part 1): `expires_at` is cut to whole seconds, 30 days after the sending. Reason: the times are compared as text in both databases, and texts with and without a part below a second are not in their order. A proposal can so expire up to a second early, never late.
- D10 (2026-12-30, part 1): reopening one that is open answers it as it is and writes nothing, its expiry neither. Reason: PR-04.6 speaks of closed ones, and a second click must not give more time.
- D11 (2026-12-30, part 1): there is no lock of its own on a proposal's row: every write locks the diagram's row first, which is enough. `06-data-model.md` says so now.
- D12 (2026-12-30, part 2): a refused proposal is answered in the core's words, cut to 100 characters a word and 400 in all, where `POST /v1/diagrams` has words of its own. Reason: PR-01.2 asks for the core's message, which names what the sender may read anyway; the ids and names it quotes from the patch are only as long as a message needs (AP-09.3). A failure of the core itself is told and logged without its words.

## Handoff

- Done: parts 1 and 2. A sent patch runs once on a copy of its document and comes back as what is stored, or as its refusal. No route calls it yet.
- `try_patch(document, operations, clock)` in `features/proposals/tried_patch.rs` answers a `TriedPatch`: `patch` (the operations as a JSON list, with the ids and places given), `first_changes` (`added`, `changed`, `removed`, `schemas`), `counts` as `ChangeCounts`, and `document`, the text of the diagram with the patch and without its DBML text. The refusals are `AppError`s: `InvalidSchema` with `op_index`, the new `NoChanges` (422 `no_changes`), `SchemaTooLarge`, and `FormatTooNew` for a stored diagram of a newer version.
- For part 3: read the sent patch with `read_patch` first, which finds the size, version, shape and depth; its `PatchProblem` becomes field errors in `features/api/creating.rs`, to be shared. `try_patch` runs on an import's thread but takes no place: take one of the `ImportPlaces` before it and keep it until the proposal is stored. `no_changes` has to come into `openapi/v1.json` with the route.
- For part 3: `document` can be larger than `max_diagram_bytes`, which `try_patch` does not look at. Live batches are refused then, so such a proposal could never be applied; `diagram_too_large` at sending would tell it at once.
- For part 5: `NoChanges` is 422; D5 wants 409 for an apply, so that is an answer of its own. `CoreSession` (`features/diagram_making/core_session.rs`) is the core driven by messages, shared now with `made_diagram.rs`.
- For `proposals-panel` (D6): the rows of a new table are in the stored patch and in the digest, but `added` names only the table, so the review has to say itself how many rows come with it.
- Seen in the code, not measured: `table.duplicate` copies a table's sample rows, so a small patch with many copies of a table with many rows makes a very large document. `POST /v1/diagrams` and live batches run the same operation.
- From part 1, the port: `ProposalRepository` in `features/proposals/repository.rs`, `proposals` in `AppState`, `NoProposalRepository` in `tests/common/mod.rs`. Every call takes `now`. An outcome is an enum (`AddOutcome`, `DeclineOutcome`, `ReopenOutcome`), not an error: there is no `too_many_proposals` or `proposal_closed` in `error.rs` yet, parts 3 and 4 add them. `NotOpen` and `AlreadyOpen` carry the whole entry, so the state and who closed it are in it.
- For part 3: `add_proposal` takes the `KeyedRequest` and gives the key its proposal in the same transaction. `IdempotencyService::take` answers a `MadeByKey` (`Diagram` or `Proposal`); a diagram's request that finds a proposal answers `idempotency_key_reused` already (`diagram_making/service.rs`), the other direction is part 3's, and so is a test through the routes. `find_proposal_entry` finds one by its id alone, without the patch.
- For part 4: a list is in the order of the ids, so `after` is the id of the last entry; an id is made by the clock's UUID v7. `delete_proposal` takes the check for `comment` and judges `edit` itself for somebody else's.
- For part 5: an apply writes `state`, `closed_at`, `closed_by`, `applied_revision` and `applied_version_id`; the table refuses `applied` without a revision. The version has to be stored before the proposal names it. `state_at` and `proposal_sql.rs` read it already.
- For parts 3 to 8: `proposals` is in `STAYING_TABLES` of `tests/diagram_moves.rs`. `proposal_store` is in `scripts/ci/server-tests-on-both-databases.ts` as a test with a database; `proposal_digest` and `proposal_patches` are there as tests without one.
- The migration is 0026 in both folders. `assistant-server` (#1366) has one too: whichever merges second moves its number up, and with it `LAST_MIGRATION_BEFORE_PROPOSALS` in `tests/migrations.rs`.
- Ran: `cargo check` (the server and `proposal_patches`), `cargo clippy`, `cargo fmt --check`, and `bun run check`, which has only the five known errors about WASM modules that are not built here.
- Not run yet, CI runs them for the first time: `tests/proposal_patches.rs` and the three unit tests in `tried_patch.rs`; and what part 1 named, on SQLite.
- CI: open on this part's commits. On `7169fa8d`, which the part began with, `server tests (PostgreSQL 15)` passed and `rust (ubuntu-latest)` failed without a failed test: the runner had no space left while it built the test programs. That job builds with line tables alone now (`CARGO_PROFILE_DEV_DEBUG` in `ci.yml`), so part 1's tests on SQLite have yet to run to their end. Not measured how much room that gives; if it happens again, the PostgreSQL job may need the same. `server e2e` had not ended when this part pushed.
- For every part: push nothing until `rust (ubuntu-latest)` and `server tests (PostgreSQL 15)` on the commit the part began with have ended, so that each part's tests run to their end once.
- Checked by the adviser on 2026-12-30: the commits, `try_patch`, the shared core session, the refusals and the tests were read; the tests run on `c2ae40dc`.
- Left: parts 3 to 8.
- Decisions: D1 to D12, D12 new.
- Files: `features/proposals/tried_patch.rs`, `features/diagram_making/core_session.rs`, `made_diagram.rs`, `error.rs`, `tests/proposal_patches.rs`.
- Open questions: none.
