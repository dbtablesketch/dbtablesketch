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
- [x] Part 3 Sent and read through /v1 (2026-12-30)
- [x] Part 4 Read, declined, reopened, deleted (2026-12-30)
- [x] Part 5 Applied, with its version (2026-12-30)
- [x] Part 6 A diagram that changed meanwhile (2026-12-30)
- [x] Part 7 Told to the right people only (2026-12-30)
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
- D13 (2026-12-30, part 3): what the operations of one patch add is bounded in the core, by the largest diagram and the import limit together, and what an operation takes away makes no room (`CoreEnvironment::most_bytes_added_by_a_patch`). Reason: both ways a program sends a patch go through `try_operations`, and copying and deleting a large table again and again would cost the same work.
- D14 (2026-12-30, part 3): the hash a key is compared by has the path in it for a proposal, so the same bytes for another diagram are `idempotency_key_reused`, also while the first request runs. `POST /v1/diagrams` keeps its hash of the body alone. Reason: AP-07.3, and keys that are stored already stay good.
- D15 (2026-12-30, part 3): `closed_at` is null for an expired proposal, since nobody decided; a blank message counts as none. The rights come before the fields of the body, so whoever may not send a proposal hears nothing else.
- D16 (2026-12-30, part 4): the routes of `/api` name people as discussions do, with id and name, and the patch is answered as `ops` and `first_changes`, the names `patch.review` takes. Reason: the panel knows one's own proposals by the id, and the browser hands both on as they are.
- D17 (2026-12-30, part 4): a list answers `next_after`, `null` on the last page, and `open_count` whichever list is asked for. A blank reason counts as none, as a blank message does. Reason: the badge needs the number on both tabs, and one more request would only tell what the server knows.
- D18 (2026-12-30, part 5): an apply first looks in the database for changes that another server took, and after five tries that another server was faster each time it answers `review_outdated`. Reason: the person may have reviewed on another server, whose changes this one would else see up to 30 seconds later, and a wrong refusal is worse than one short query. To look again is the right step in both cases.
- D19 (2026-12-30, part 5): the version copies the stored document while that is of the revision just before, and has the open document only when batches came after it. Reason: a document that was saved as a whole is answered as it was sent, so only the stored text is byte for byte what `GET` answered (VH-07.1). The known fact of the part file holds only once a batch came after the saved document.
- D20 (2026-12-30, part 5): a `batch_id` that is no UUID v7 in lowercase answers 422 `invalid_fields` with `batch_id_invalid`, one the diagram has `batch_id_taken`, and a `digest` that is not 64 lowercase hex digits `digest_invalid`. A diagram that would be too large answers 413 `diagram_too_large`. Reason: PR-04.1 names none of these, and the panel has to tell a mistake of its own from a changed diagram.
- D21 (2026-12-30, part 6): "a value the proposal removes" in PR-05.3 is a field it empties, as a default set to null. An object that the proposal deletes has no label when somebody edited it since: `first_changes` keeps only its name, as `09-core-interface.md` says. Reason (put right in part 7): the review lists it whole as it is now, and that is all a person is told; the digest catches only an edit made while a review is open (PR-05.4), not one between the sending and the first look.
- D22 (2026-12-30, part 7): the open proposals are counted for a `proposal` message after the write, one message after the other, so the last number told is the newest; two writes at the same moment may both be told with the number after both. Reason: it needs no lock around the writes, and the badge is right in the end.
- D23 (2026-12-30, part 7): what stores nothing is told to nobody: a refusal, a request sent again with its key, reopening an open one. A write that another server on the same database took is not told either. Reason: `09-core-interface.md` has no count to compare with, as discussions have, and says that the list is read again after `joined`.
- D24 (2026-12-30, part 7): the move dialog counts open and closed proposals, as it counts open and resolved discussions, and says only "Its 2 proposals go with it.". Reason: all of them move, and no text may say yet where they are seen.
- D25 (2026-12-30, part 8): the example in `openapi/v1.json` is a proposal for the diagram its `/schema` example shows, with the three changes of AP-07.6, and a test stores that diagram and sends the body as it stands. Reason: a reader can follow each id from one example to the other, and neither can go stale alone.
- D26 (2026-12-30, part 8): the changelog says nothing of the two routes of `/v1` yet; `proposals-panel` writes one entry for all of it. Reason: a line about sending has to say that a person applies the proposal, and no page offers that before the panel.
- D27 (2026-12-30, part 8): the times of sending and applying on 2,000 tables are printed by `tests/proposal_speed.rs` in CI's optimized run, and not judged. Reason: no criterion has a limit for them.

## Handoff

- Done: parts 1 to 7. Whoever has the diagram open is told of each stored write of a proposal, a proposal shows nowhere but in its own answers, no token decides about one, and one stays when its sender goes.
- The live message: `ProposalService` hands `ProposalNews` to `LiveService::tell_proposal` once a write is stored; `apply`, `decline`, `reopen` and `delete` go through `write_and_tell`, a task that goes on when the browser hangs up, and `send` tells at the end of its own task. `LiveDiagram::tell_proposal` counts and tells over the listeners of the discussions, so the end of a level holds for both. `LiveEvent::Discussion` is `LiveEvent::BesideBatches` now. After an apply the batch comes first, then `proposal`.
- The type is `LiveProposalMessage` in `packages/core-protocol/src/live.ts`, with its examples in `fixtures/live-messages.json`. The editor of today passes over it, as over every message it does not know (`live-session.svelte.ts`, the `default` of `#receive`), so one that is open during an upgrade goes on.
- The move: `GET .../place` has `proposal_count`, and the dialog a sentence for it (`features/diagrams/move-diagram-dialog.svelte`; it is not in `features/dashboard/`). The design preview's dialog has none.
- Tests: `tests/live_proposals.rs` (PR-01.1 and the messages), `tests/proposals_in_public.rs` (PR-01.5), `tests/proposals_of_accounts.rs` (PR-07.2, PR-07.5), `pr_01_5_a_moved_diagram_...` in `tests/diagram_moves.rs`, and `apps/web/tests/server/move-diagram-proposals.spec.ts` for the dialog. PR-07.2's half about `/mcp` waits for `mcp-server`: `pr_07_2_the_table_of_v1_only_sends_and_reads_proposals` is the pattern.
- Shared steps that moved: `PublicLibrary` in `tests/common/public_library.rs`, `answers_from_the_document`, `upload_thumbnail` and `version_document` in `tests/common/document_answers.rs`, `LiveServer::change_level`, `RouteServer::send_with_api_token`, and `proposal_rules` in `proposal_steps.rs`.
- How an apply runs, and the order of its refusals (403 or 404, 422 for the body, 503 `busy`, 409 `proposal_closed`, 422 `batch_id_taken`, 409 `proposal_does_not_fit` with `op_index`, 409 `no_changes`, 409 `review_outdated`, 413 `diagram_too_large`): `LiveDiagram::apply_proposal`, `features/proposals/applying.rs` and D18 to D20.
- For tests: `tests/common/proposal_steps.rs` has `review_on`, `digest_on`, `add_proposal_with_patch`, `apply_body`, `send_apply`, `stored_library` and `everything_but_sessions`, `tests/common/v1_proposals.rs` those of `/v1`. While `hold_diagram` holds SQLite's one writing connection, no test may call `contents()`. A second apply needs another `batch_id`. A test that sends every line of `V1_ROUTE_RULES` and wants success calls `add_example_proposal` first, and a new `/v1` error code needs a test that meets it.
- For part 8: no changelog line was written, neither for the routes nor for the dialog's sentence.
- For part 8, from the Handoff of `assistant-server`: `library_with_everything_around_it` in `tests/assistant_privacy.rs` gets a proposal, with its title, message and id among the private texts (AI-06.2), and a test has to prove that the bound on `table.duplicate` (D13) holds for a suggestion of the assistant and for `suggested_ops`. The bound itself is there since this merge: `diagram_making/patch_review.rs` takes `max_diagram_bytes`, which `AnsweringService` hands down. `tried_patch.rs` has a `review_patch` of its own that does nearly the same, which part 8 may make one.
- The migration is `0027_proposals.sql` in both folders, after `0026_assistant.sql`, and `LAST_MIGRATION_BEFORE_PROPOSALS` is 26.
- For `proposals-panel`: the body of an apply is `{ batch_id, digest }`, the answer `{ revision, version_id }`. After `review_outdated`, `proposal_does_not_fit` and `no_changes` the panel makes the review again; the same digest may come out, and then applies. `proposal_closed` has `state`, `closed_at` and `closed_by`. `edited_since` has the value then (`before`) and now; the proposed one is `after` in the same object of `changed`. A table is in `changed` when only something in it changed, so a new column counts as one added and one changed. The rows of a new table are in the patch and the digest, but `added` names only the table, so the review has to say itself how many rows come with it (D6). When an object is gone, the core's message has its id and not its name (PR-05.2's words need the name from elsewhere).
- For `proposals-panel`, D21: an object that the proposal deletes and that somebody edited between the sending and the first look gets no label. The review lists it whole as it is now, and that is all a person is told. The adviser puts this into the words of PR-05.3 at the fold.
- For `proposals-panel`, the live message: expiry sends none, so the panel works it out from `expires_at`; the list is read again after each `joined`. Between two servers on one database nothing is told until then (D23), which PR-02.2 may want to have as the discussions do.
- Merged: develop at `1ad0b832` with `assistant-server` (#1366), both sides kept in the six files that conflicted; `CoreSession` stays in `diagram_making/core_session.rs`, where part 2 moved it. The branch adds no crate, and no new one may be GPL or AGPL (Apache-2.0, D38).
- Ran: `cargo check` (the server, and the five test files that are new or changed most), `cargo clippy`, `cargo fmt --check`, and `bun run check`, which has only the five known errors about WASM modules that are not built here.
- Not run yet, CI runs them for the first time: the test files named above, the examples in `messages.rs` and `live.test.ts`, the tests of `diagram-place-client` and `live-session` with their new lines, and `discussions_in_public`, `discussions_in_documents`, `live_discussions_access` and `proposal_rights` with the shared steps.
- CI: open on this part's commit. On `25820cda`, which the part began with, `rust tests (SQLite)` and `server tests (PostgreSQL 15)` passed, so part 6's tests hold on both databases and nothing had to be fixed; only `server e2e (2/5)` still ran at the push, which may have cancelled it. Develop has the landing page (#1383) since the merge, without a conflict.
- For every part: push nothing until `rust tests (SQLite)` and `server tests (PostgreSQL 15)` on the commit the part began with have ended, so that each part's tests run to their end once.
- Checked by the adviser on the commit, the message and who gets it, the tests by name, D22 to D24 and what the merge changed in the assistant; CI on its head commit was still open
- Left: part 8.
- Decisions: D1 to D24, D22 to D24 new, and the reason of D21 put right.
- Files: `features/proposals/told_event.rs` (new), `features/proposals/service.rs`, `features/live/` (`messages.rs`, `live_diagram.rs`, `service.rs`, `discussion_listeners.rs`, `connection.rs`), the move (`place.rs`, `dto.rs`, `diagram_move_sql.rs`, both `diagram_moves.rs`), the dialog with its client and words, `packages/core-protocol`, `docs/plans/09-core-interface.md`, `scripts/ci/server-tests-on-both-databases.ts`, and the tests above.
- Open questions: none.
