# Part 4: The list, and whose it is

## Goal

A walk through 250 diagrams meets each once, and never one that is not the person's to see.

## Read first

1. This plan's README and part 3's Handoff.
2. AP-01.4, AP-01.5 and AP-02 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The rights matrix, API (rows T1 to T6, C3, B5) in D24 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- The dashboard's list is `crates/dbtablesketch-server/src/infrastructure/db/diagram_list_sql.rs`: it has the levels and places, and another order. Two diagrams can have one `created_at`, so the id decides then, in both databases with the same rule for comparing.
- A diagram one is a guest on is in no place of one's own, so no token reaches it, also not by its id.
- Cursors: `features/audit/cursor.rs` has one, with its refusal.
- AP-01.4 needs a `read_write` route, and there is none before `api-creating`: test the scope with a route that only the test's router has, or in a unit test of the extractor.
- `DS-02.1` (`discussions-writing.spec.ts:171`) failed in `server e2e` of `0847c17e` on both tries. Look whether it fails on the starting commit too: when it does, it is no flake, and Handoff says so with the error; this task does not mend it unless its own change caused it.
- `0.1.0-beta.3` is about to be merged into develop (#1313, only version numbers). Merge develop in once `release-upgrades` (#1300) is there too, not before.
- Begin with the check runs of `1590ab1f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api/` (`handlers.rs`, `dto.rs`, `cursor.rs` new), `crates/dbtablesketch-server/src/features/diagrams/repository.rs`, `crates/dbtablesketch-server/src/infrastructure/db/` (`diagram_list_sql.rs` or a file of its own, both databases), `crates/dbtablesketch-server/tests/v1_list.rs`, `crates/dbtablesketch-server/tests/v1_rights.rs` (new).

1. **The query**: place, level at least view, before the cursor, newest made first, one more than the limit; look at its plan with 10,000 diagrams.
2. **`limit` and `cursor`** with their refusals.
3. **`v1_rights.rs`** over the table: level none, another place of the same person, another team, a guest's diagram and an unknown id with one body; a level lowered and raised between two requests; an admin's token.
4. **The two doors**: a token on every `/api` route that needs a user, a cookie on every `/v1` route, and no cookie in any answer.
5. **The walk** of AP-02.3 with saves, renames, new and deleted diagrams in between.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-01.4, AP-01.5 and AP-02.1 to AP-02.4 have Rust tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No answer tells how many diagrams were left out.
- Tick this part in README Status and rewrite README Handoff.
