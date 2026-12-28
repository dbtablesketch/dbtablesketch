# Part 2: Reading and marks

## Goal

The panel and the badges can be drawn from three requests, and each person's unread marks are right.

## Read first

1. This plan's README and part 1's Handoff.
2. D27 in `docs/plans/04-decisions.md`, Unread.
3. DS-02.3, DS-02.6 and DS-03 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `features/audit/cursor.rs` is a cursor that goes on where the last page ended; a broken one answers 422.
- Unread is a message by somebody else whose `number` is above the person's `last_read_number` and whose `stored_at_count` is above their `read_before` (D2).
- Resolving, reopening and attaching elsewhere never make a thread unread.
- `examples/live_batch_speed.rs` shows how a time on 2,000 tables is measured in CI.
- One's own answer writes no read mark (adviser): a message of somebody else that came in just before may not have been seen, and one's own never counts as unread anyway. Record it as a decision.
- The adviser reads part 1's code while you work and sends what it finds into this tab.
- `live-code` (#1174) is merged soon: when `develop` moves, merge it in with your next push and look at the migration numbers again.
- Begin with the check runs of `22029df0`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/discussions/`, both adapters, `crates/dbtablesketch-server/src/infrastructure/db/discussion_sql.rs`, the route tables, `crates/dbtablesketch-server/tests/discussion_reading.rs`, `crates/dbtablesketch-server/tests/discussion_marks.rs` (new).

1. **`GET /discussions?status=open|resolved&cursor=`** (row `Open`): 50 threads by their newest message, each with its anchor, the beginning of its first message (cut on the server at a character, 300 at most), the number of answers, the newest message's author and time, and whether it is unread. A thread that gets a message between two pages is neither lost nor shown twice in a way that breaks the list; say in the handler what happens.
2. **`GET /discussions/{thread_id}?cursor=`** (row `Open`): the thread with 100 messages from the newest, in their order.
3. **`GET /discussions/summary`** (row `Open`): for each anchor with an open thread its open and unread numbers, the whole diagram's too, the number of all unread threads, and `discussion_count`. One query for all; no document is read.
4. **`PUT /discussions/{thread_id}/read`** with the last message seen (`message_id`): 204; the mark only goes up. A message of another thread is 404.
5. **`PUT /discussions/read`**: everything in the diagram is read, 204 (Mark all as read).
6. **The first look** (D6) of the summary or the list makes the row with the count of that moment; two at once make one.
7. **Measure** the summary with 500 threads of 20 messages on CI and write the time in Handoff.

## Steps

1. `git pull` on `feat/discussions-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-03.5 (two people, two sessions) and DS-03.6 have Rust tests on both databases, and so do both cursors, with a message coming in between two pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `summary` and `read` are never taken for a thread id.
- Tick this part in README Status and rewrite README Handoff.
