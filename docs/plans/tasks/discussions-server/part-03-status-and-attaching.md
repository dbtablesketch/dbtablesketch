# Part 3: Status and attaching

## Goal

A thread can be settled, opened again and moved to what it is about, and two people at once leave one clear result.

## Read first

1. This plan's README and part 2's Handoff.
2. DS-04 and DS-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- A reply reopens a resolved thread since part 1.
- The anchor is looked up in the document as last confirmed, before the transaction, by part 1's function.
- No run has shown a Rust test of parts 1 and 2 yet, since each push took the place of the run before. Let `rust (ubuntu-latest)` and `server tests (PostgreSQL 15)` on the commit below finish before your first push, fix what failed first, and write the summary's times into Handoff.
- The adviser reads part 2's code while you work and sends what it finds into this tab.
- `live-code` (#1174) is merged soon: when `develop` moves, merge it in with your next push and look at the migration numbers again.
- Begin with the check runs of `8901de14`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/discussions/`, both adapters, the route tables, `crates/dbtablesketch-server/tests/discussion_status.rs` (new).

1. **`PUT /discussions/{thread_id}/status`** (row `Discuss`) with `open` or `resolved`: 200 with the thread without its messages; anything else 422 `invalid_status`. Resolving a resolved one keeps the first person and time and raises no count, and so does opening an open one.
2. **`PUT /discussions/{thread_id}/anchor`** (row `Discuss`): 200 with the thread; 422 `anchor_not_found` as in part 1, also for a thread whose own object is gone. Status, messages and every mark stay; `last_anchor_name` becomes null.
3. **Both orders** of a reply and a resolve at the same moment: hold one transaction open in the test, as the tests of `diagram_moves.rs` do.

## Steps

1. `git pull` on `feat/discussions-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-04.3 with both orders and DS-05.4 have Rust tests on both databases; DS-04.1's, DS-04.2's and DS-05.3's routes too.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Neither request makes a thread unread for anybody.
- Tick this part in README Status and rewrite README Handoff.
