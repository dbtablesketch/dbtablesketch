# Part 2: Live panel and badges

## Goal

Two people talk in a thread as in one room.

## Read first

1. This plan's README and part 1's Handoff.
2. RT-03 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Handoff of the archived `discussions-panel` and `discussion-badges`.
4. The files the Code section names.

## Known facts

- `LiveSession.#receive` (`apps/web/src/lib/features/live/live-session.svelte.ts`) drops these messages today. They go to a listener beside `onPeople`, which is called before `#inOrder` since it needs nothing of the document, and never into the worker or the queue of batches.
- The numbers of the badges and of the tab are `DiscussionSummary` (`apps/web/src/lib/features/discussions/discussion-summary.svelte.ts`): one answer, read whole, and an older one is dropped. `tellingOfChanges` asks for it after each own write and read mark; with a live connection that second reading should not be needed.
- Attaching elsewhere is a mode of the canvas (`attach-mode.svelte.ts`): it goes on when somebody else attaches or resolves the discussion meanwhile, and ends when the thread is deleted.
- The panel can show the list of one object, which the server filters (`anchor_kind`, `anchor_id`): an event about another object changes nothing there, and `anchor_changed` can bring a thread into that list or take it out.
- `DiscussionsState` and `ThreadState` (`apps/web/src/lib/features/discussions/`) read everything through `DiscussionRequests`; the state exists only after the panel was opened, the summary of the badges from the start.
- One's own write comes back as an event, before or after its REST answer: neither may show a message twice. The ids are made by the browser.
- The list is ordered by the newest message and read page by page: an event for a thread that is not loaded changes numbers, not the pages.
- The 11 new tests of part 1 run for the first time on the starting commit: mend first what fails there. Then compare `live_batch_speed` with the earlier numbers in Handoff (RT-01.9) and write both down.
- `message_deleted` has the message's id, and the emptied first message when that one stays (D13); the last message of a thread is told as `thread_deleted`. Each kind needs a step of its own in the test with three people.
- `discussion_read` comes back to the tab that sent the request too (D11): it must not start another read mark, or two tabs answer each other without end.
- Begin with the check runs of `63a80501`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/live/live-session.svelte.ts`, `live-connection.ts`, `fake-live-connection.ts`, `apps/web/src/lib/features/discussions/live-discussions.svelte.ts` (new, with a Vitest file), `discussions-state.svelte.ts`, `thread-state.svelte.ts`, the summary of the badges, `fake-discussions.ts`, `apps/web/tests/server/discussions-live.spec.ts`, `apps/web/tests/server/discussions-live-gaps.spec.ts` (new).

1. **`LiveDiscussions`** holds the count, puts an event with the next number into the summary, the list and the open thread, ignores one that is not newer, and on a gap reads the summary, the list and the open thread again, one reading at a time.
2. **Each kind** has one function; what cannot be worked out from the event (unread numbers after a deletion) is read again.
3. **`discussion_read`** clears the dot, the badge and the number.
4. **A lost connection** compares the count of `joined`.
5. **Playwright** with three people, one of them a guest and one with view: every kind within 1 second in the panel and on the badges; three events of each kind dropped, then the panel equals a fresh reload; the undo steps and the save status stay.

## Steps

1. `git pull` on `feat/discussions-live-and-mails`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-03.1, RT-03.3, RT-03.5 and RT-03.7 have Playwright tests on the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The panel's files are still loaded only when it opens.
- Tick this part in README Status and rewrite README Handoff.
