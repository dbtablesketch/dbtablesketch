# Part 6: Four tools, and suggestions that were checked

## Goal

Nothing a model writes reaches a person before the core has run it.

## Read first

1. This plan's README and part 5's Handoff.
2. AI-03, AI-05 and AI-06.5 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, An answer is a patch.
4. The answer of `patch.review` in `docs/plans/09-core-interface.md`.
5. The files the Code section names.

## Known facts

- `patch.review` with `gives_ids: true` gives made objects their ids once (`crates/dbtablesketch-core/src/editing/patch_review.rs`). A later part runs on the document with the parts before it, so its ids of earlier objects are the model's: they have to be put in place of the ids the server gave. When `proposals-server` has merged, its `tried_patch.rs` does most of this.
- The review and the places run on a thread with a stack of a fixed size, as imports do (`features/diagram_making/`).
- Arguments of a call can be broken JSON, a text in place of an object, or deep: each is an answer to the model, never a failure of the request.
- All parts together are one suggestion: the operations in order, which the browser reviews with `patch.review` and applies with the `digest`.
- Push nothing until the jobs `rust (ubuntu-latest)`, `server tests (PostgreSQL 15)`, `js` and `server e2e` on the commit named below have ended: the tests of `tests/assistant_requests.rs` and all tests on SQLite of parts 1 to 5 run there for the first time. Fix what failed first, and push once with everything. This goes before the rule not to wait.
- `proposals-server` (#1381) runs beside this part and has not merged: its `tried_patch.rs` is not on this branch. Copy nothing from its branch; write what this part needs small, so that the task that merges second can bring the two together. It changes `error.rs`, `features/api/creating.rs` and `features/diagram_making/import_thread.rs` now: change these three only where it cannot be helped.
- Names in an answer to the model (a reason, a table that does not exist) were typed by people or written by the model: those of the diagram stand between marks, as `names_between_marks` does it.
- Begin with the check runs of `7541c963`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/tools.rs`, `crates/dbtablesketch-server/src/features/assistant/suggestion.rs`, `crates/dbtablesketch-server/src/features/assistant/findings.rs` (new), `crates/dbtablesketch-server/tests/assistant_suggestions.rs`, `crates/dbtablesketch-server/tests/assistant_tools.rs` (new), fixtures of scripted answers.

1. **`suggest_changes`**: each part tried on a copy, whole or not at all; at most 3 tries for what fails in one answer, then the reason in names.
2. **The bounds**: 500 added tables, 10 MB.
3. **`read_tables`** answers tables of this diagram only, within the bound; **`report_findings`** and **`suggest_layout`** take their lists, with names that exist.
4. **Scripted answers** of AI-05.1 against documents, the rest byte for byte as before; AI-05.4 for each refused operation; sample rows in a new table are allowed, as in a proposal.
5. **Another tool's name**, and every operation called with the attack fixture: document and `revision` stay.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-03.2, AI-05.1, AI-05.4 and AI-06.5 have tests that name them; AI-03.3 and AI-03.6 have their Rust half.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No tool takes an address or an id of a diagram.
- Tick this part in README Status and rewrite README Handoff.
