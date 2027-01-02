# Part 2: Requests and state

## Goal

Everything the panel does is a tested class before anything is drawn.

## Read first

1. This plan's README and part 1's Handoff.
2. The Decisions and Handoff of `docs/plans/archive/discussions-server/README.md`.
3. DS-01 to DS-04 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- The wire shapes are in `crates/dbtablesketch-server/src/features/discussions/dto.rs`; errors are `AuthRequestError` with a code. `ServerApiRequester` (`server-api/server-api-request.ts`) sends, and `users-client.ts` is a client that checks what it is answered.
- The list goes by a cursor of the newest message: a thread that gets a message between two pages is on no later page, and the later page's `discussion_count` is higher. Then read the first page again and put threads together by id.
- Messages of a thread come from the newest page backwards.
- `Mark all as read` takes the `discussion_count` the reader has seen, never a fresh one.
- `request-problem.ts` of `features/teams/` turns a failure into words and knows a lost session.
- Look for how the app makes a UUID v7 already; the server refuses any other version and spelling.
- `ds_04_3_a_reply_and_a_resolve_at_once_leave_what_the_last_one_stored` (`crates/dbtablesketch-server/tests/`) failed once on a slow PostgreSQL runner: it gives one request a head start of 100 ms. Have it wait for what it needs (that the first request holds or waits for the row) in place of a time, in a commit of its own.
- None of part 1's tests had a result at the handover. `slow-texts.timing` allows 50 ms for a text: if it misses on CI, lower `maximumWork` and leave the 50 ms.
- `plainBeginning` pulls the Markdown parser in with it, so the list needs it too: keep the state's classes free of it and let the components call it, or the parser ends up outside the loader (DS-10.6).
- `live-editor` (#1213) is about to be merged. This part still touches only files of its own and the one Rust test; the next one merges develop in.
- Begin with the check runs of `7873a23b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/server-api/discussions-client.ts` (new), `apps/web/src/lib/features/discussions/discussions-state.svelte.ts`, `thread-state.svelte.ts`, `message-drafts.svelte.ts`, `fake-discussions.ts` (new), their Vitest files, `apps/web/src/lib/i18n/discussion-messages.ts` (new).

1. **`DiscussionsClient`**: one method for each request, answers checked field by field, `null` authors allowed.
2. **`DiscussionsState`**: tab (`open` or `resolved`), pages, the filter to one object (used by `discussion-badges`), the open thread, loading and problem. An answer that belongs to a tab or thread left meanwhile is dropped.
3. **`ThreadState`**: its messages, older pages, sending, changing, deleting, resolving, reopening, and what was last marked as read. A sent message stands at the end as "Sending" and becomes the server's; a failure puts reason and Try again beside the text, with the same ids.
4. **`MessageDrafts`**: the unsent text and its ids for each thread, for a new one and for a changed message.
5. **Undo of Resolve**: 10 seconds by a clock a test can set; it is gone when the thread is left or answered.
6. **`fake-discussions.ts`** answers like the server from memory: the design preview and the tests use it.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Vitest covers two pages with a message in between, an answer that comes too late, a failed send tried again with the same ids, and the end of Undo.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No class knows a component or the core.
- Tick this part in README Status and rewrite README Handoff.
