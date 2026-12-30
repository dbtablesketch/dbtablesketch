# proposals-server Proposals on the server (#184)

Task A5 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D30). After it a program with a `read_write` token sends a change to a diagram, and a signed-in person applies, declines, reopens or deletes it through `/api`. The panel that shows it is the next task, `proposals-panel`, and no beta is released between the two.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue proposals-server part N from docs/plans/archive/proposals-server/README.md.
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
- [x] Part 8 The whole way, and ready (2026-12-30)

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

- Done: parts 1 to 8. A program reads a schema, proposes three changes and a person applies them (`tests/v1_proposal_example.rs`), and the description's own example is sent as it stands (D25).
- Also in part 8: the assistant's two bounds that waited are proven. `ai_03_6_a_part_that_copies_a_large_table_again_and_again_ends_early` (`tests/assistant_suggestions.rs`) takes the bound on `table.duplicate` (D13) through a suggestion and through `suggested_ops`, and `library_with_everything_around_it` (`tests/assistant_privacy.rs`) has a proposal with its title, message, table name and id among the private texts.
- One review of a patch in place of two: `review_on_this_thread` in `diagram_making/patch_review.rs`, which `tried_patch.rs` and the assistant both call. A failure of the core itself is told apart there, for both.
- Numbers: how long sending and applying take on 2,000 tables, on SQLite and PostgreSQL, and the size of the image are in the description of #1381, read from CI's run on its head commit (`tests/proposal_speed.rs`, D27; the check of the image's budget in `docker.yml`).
- Ran: `cargo check` with the four test files that are new or changed most, `cargo clippy`, `cargo fmt --check`, and `bun run check`, which has only the five known errors about WASM modules that are not built here.
- Fixed first: on `293b3403`, which the part began with, two tests failed on both databases and every other check that had ended was green. Neither was a fault of the server. `pr_04_1_a_failure_at_any_of_the_three_...` took part 7's `proposal` message for a mistake, and now checks that it comes once and after the batches; `pr_01_5_proposals_are_in_no_document_...` read Markdown with a step that expects JSON.
- A test in a file of `databaseTestFiles` that opens no database stands in `TESTS_WITHOUT_A_DATABASE` (`tests/common/test_database.rs`), else the `acceptance` job fails: two that only read the tables of routes were missing there.
- Merged: develop at `aca7f090` (the landing page and the fold of `assistant-server`), without a conflict. The migration is `0027_proposals.sql` in both folders and still the next free number.

For the fold, criterion by criterion (each has a test that names it):

- Whole, to be ticked: AP-07.1 to AP-07.6, PR-01.1 to PR-01.5, PR-04.1, PR-04.2, PR-04.5 to PR-04.7, PR-05.1, PR-05.3, PR-05.4, PR-06.1 to PR-06.3, PR-07.1, PR-07.5, VH-07.1, VH-07.2, and what waited for T5 and T6: AP-01.3, AP-01.4, AP-09.1, AP-10.1, AP-11.3. AI-06.2 is complete too, now that its data has a proposal.
- Not yet: PR-05.2 waits for `proposals-panel` (its server half is in `tests/proposals_on_newer_diagrams.rs`), PR-07.2 for `mcp-server` (all but `/mcp` is in `tests/proposals_of_accounts.rs`).
- Where to look: AP-07 in `tests/v1_proposals.rs`, `v1_proposal_reading.rs`, `v1_idempotency.rs` and `v1_proposal_example.rs`; PR-01 in `live_proposals.rs`, `proposal_patches.rs`, `v1_proposals.rs`, `proposals_in_public.rs` and `diagram_moves.rs`; PR-04 and VH-07 in `proposal_applying.rs`, `proposal_moment.rs` and `proposals_api.rs`; PR-05 in `proposals_on_newer_diagrams.rs`; PR-06 in `proposal_store.rs` and `proposals_api.rs`; PR-07 in `proposal_rights.rs` and `proposals_of_accounts.rs`. AP-01, AP-09.1 and AP-10.1 walk `V1_ROUTE_RULES` or name T6 in `v1_door.rs`, `v1_rights.rs`, `v1_errors.rs` and `v1_entity_tags.rs`; AP-11.3 is `common/openapi_answers.rs` with `scripts/ci/openapi-codes-met.ts`.
- PR-05.3 needs D21's words at the fold: an object that the proposal deletes and that somebody edited between the sending and the first look gets no label. The review lists it whole as it is now, and that is all a person is told.

For `mcp-server`:

- Send: `ProposalService::find_open_to_proposals(person, team_id, diagram_id)` first (404 or 403 `forbidden`), then `ProposalService::send(person, diagram, ProposalOrder { title, message, operations, sent_through: SentThrough::Mcp }, keyed_request)`. The texts are read with `read_title` and `read_message` (`features/proposals/proposal_texts.rs`), the patch with `read_patch` (`features/diagram_making/patch_input.rs`; `read_patch_field` above it is for `features/api/` alone). `features/api/proposals.rs` is the pattern.
- The import place is taken inside `send`, so a tool must not take one of its own around it: with one place that would wait for itself.
- A key is a `KeyedRequest { token_id, key, body_hash }`; `06-data-model.md` has the form of a tool's key (`mcp`, a space, a SHA-256). `send` answers the first proposal for a key that made one before, but does not say that it was there already, which MC-04.5 asks for: `send_once` knows it from `MadeOnce`, so its answer has to carry it.
- Read: `ProposalService::find_in_place(person, team_id, proposal_id)`; the address of the review is made by `V1ProposalBody::from_seen`.
- PR-07.2's half about `/mcp`: `pr_07_2_the_table_of_v1_only_sends_and_reads_proposals` is the pattern.

For `proposals-panel`:

- The routes, below `/api/diagrams/{diagram_id}/proposals`: `GET` (`state` `open` or `closed`, `after`; answers `proposals`, `next_after`, `open_count`), `GET /{proposal_id}` (with `ops` and `first_changes`), `POST .../apply`, `.../decline` (`reason`), `.../reopen` and `DELETE`. `ops` and `first_changes` go into `patch.review` as they are, and its `digest` into the apply: `apply_as_reviewed` in `tests/common/proposal_steps.rs` does it from end to end.
- The body of an apply is `{ batch_id, digest }`, the answer `{ revision, version_id }`. The refusals in their order: 403 or 404, 422 for the body, 503 `busy`, 409 `proposal_closed` (with `state`, `closed_at`, `closed_by`), 422 `batch_id_taken`, 409 `proposal_does_not_fit` with `op_index`, 409 `no_changes`, 409 `review_outdated`, 413 `diagram_too_large` (D18 to D20). After `review_outdated`, `proposal_does_not_fit` and `no_changes` the panel makes the review again; the same digest may come out, and then applies.
- `edited_since` has the value then (`before`) and now; the proposed one is `after` in the same object of `changed`. A table is in `changed` when only something in it changed, so a new column counts as one added and one changed. A new table counts with each of its columns (one of three columns is four added). Its rows are in the patch and the digest, but `added` names only the table and its columns, so the review has to say itself how many rows come with it (D6). When an object is gone, the core's message has its id and not its name (PR-05.2's words need the name from elsewhere).
- The live message `proposal` is `LiveProposalMessage` in `packages/core-protocol/src/live.ts`; the editor of today passes over it. After an apply the batch comes first, then the message. Expiry sends none, so the panel works it out from `expires_at`; the list is read again after each `joined`. Between two servers on one database nothing is told until then (D23), which PR-02.2 may want to have as the discussions do.
- Texts left for it: one changelog entry for all of it, the two routes of `/v1` and the move dialog's sentence included (D26); a row in the landing page's comparison (`website/lib/landing/feature-comparison.ts`, beside the API's rows, a rule in `AGENTS.md` since the merge); and `scopeHints.read_write` in `apps/web/src/lib/i18n/api-token-messages.ts`, which is true today ("It cannot change those that are there.") and can become "What Read does, make new diagrams in the place, and propose changes to those that are there, which a person applies or declines."

- Left: nothing in this plan. The adviser checks and merges.
- Decisions: D1 to D27, D25 to D27 new.
- Files: `openapi/v1.json`, `features/diagram_making/patch_review.rs`, `features/proposals/tried_patch.rs`, `tests/v1_proposal_example.rs` and `tests/proposal_speed.rs` (new), `tests/assistant_suggestions.rs`, `tests/assistant_privacy.rs`, `tests/common/proposal_steps.rs`, `tests/common/assistant_steps.rs`, `ci.yml` (the optimized run has the new file too), `scripts/ci/server-tests-on-both-databases.ts`, `docs/plans/10-architecture.md`.
- Open questions: none.
