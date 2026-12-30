# Part 4: Read, declined, reopened, deleted

## Goal

A signed-in person can do everything with a proposal but apply it.

## Read first

1. This plan's README and part 3's Handoff.
2. PR-04.5 to PR-04.7, PR-06 and PR-07.1 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Rows A1 to A3 in D24, `docs/plans/04-decisions.md`.
4. PR-02.1 there, for what a list has to answer.
5. The files the Code section names.

## Known facts

- `ROUTE_RULES` (`crates/dbtablesketch-server/src/features/access/route_rules.rs`) is the table of `/api`; `tests/diagram_route_levels.rs` sends each line's request with every level. Deleting a message has two lines, one's own and another person's: deleting a proposal has the same two, `Discuss` and `Change`.
- `write_discussion` (`crates/dbtablesketch-server/src/features/live/service.rs`) runs a write to its end and tells the open diagram: part 7 wants the same for proposals, so keep each write in one method of the service.
- The list names who sent and who closed (`null` for a deleted account) and through what; it never names the token (D30).
- Reopening counts for the 100.
- Push nothing until the jobs `rust (ubuntu-latest)` and `server tests (PostgreSQL 15)` on the commit named below have ended. GitHub's queue is long today, so write the whole part first and look at the jobs then.
- #1385 (`chore/split-rust-ci`) changes the CI jobs: the Rust tests run in `rust tests (SQLite)`, and `server e2e` becomes `server e2e build` with `server e2e (1/5)` to `(5/5)`. When it has merged, bring `develop` in before your push (`git merge origin/develop -m "chore:[#184] merge develop into feat/proposals-server"`); from then on these are the names to look for.
- The license of the project becomes Apache-2.0 (D38, #1389): no code from a GPL or AGPL project, and no such dependency.
- A title, a message and a reason for declining were typed by people or programs: they are in no log line and in no error's text.
- Begin with the check runs of `4d137acd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/proposals/handlers.rs`, `routes.rs`, `dto.rs` (new), `service.rs`, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/tests/proposals_api.rs`, `crates/dbtablesketch-server/tests/proposal_rights.rs` (new), `crates/dbtablesketch-server/tests/diagram_route_levels.rs`.

1. **`GET .../proposals?state=open|closed&after=`**: 50 at a time, with the number of open ones.
2. **`GET .../proposals/{proposal_id}`**: the operations and `first_changes` too.
3. **`POST .../decline`** with a reason of at most 500 characters or none, **`POST .../reopen`**, **`DELETE`** with 204 and 404 after it.
4. **409 `proposal_closed`** with the state, who and when; `too_many_proposals` for reopening.
5. **The rights** of PR-07.1, and a proposal's id below another diagram.

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-04.5, PR-06.1 to PR-06.3 and PR-07.1 have tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Nothing of the diagram changes in any of these tests: row, versions and batches are compared.
- Tick this part in README Status and rewrite README Handoff.
