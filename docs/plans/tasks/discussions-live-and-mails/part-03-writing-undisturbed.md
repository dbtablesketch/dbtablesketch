# Part 3: Writing undisturbed

## Goal

Whoever writes never loses a letter to what others do.

## Read first

1. This plan's README and part 2's Handoff.
2. RT-03.4, RT-03.6 and RT-03.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Unsent text lives in `MessageDrafts`; a thread that is gone keeps its text until the person goes back (D9 of `discussions-panel`).
- The level comes by `apps/web/src/lib/features/live/live-access-follower.svelte.ts`; at none the page shows its own message (TM-03.5).
- Who deleted a thread is `user_id` of the event; the name is among the people of `presence` or in the thread, and may be unknown: then "This discussion was deleted."
- The tests of RT-07.7, without a WebSocket, are in `apps/web/tests/server/live-unavailable.spec.ts`.
- The summary is already read again when the page becomes visible: polling adds the timer, not a second reading.
- Neither part 1 nor part 2 has a finished CI run: the push of part 2 cancelled that of part 1. Hold your first push until every job on the starting commit has ended, `server e2e`, both database jobs and `performance` too, and write the code of this part meanwhile. Mend what failed in a commit of its own.
- Write down the numbers of `live_batch_speed` beside the earlier ones (RT-01.9), and the slowest time of an event until it shows (RT-03.1 allows 1 second). When a new test fails only by time, read where the time went before you change anything; the second is the criterion's and stays.
- Begin with the check runs of `0ac27b61`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/discussions/` (`thread-view.svelte`, `message-field.svelte`, `unsent-text.svelte`, `discussions-panel.svelte`, the states), `apps/web/src/lib/features/discussions/discussion-polling.ts` (new, with a Vitest file), `apps/web/src/lib/i18n/discussion-messages.ts`, `apps/web/src/lib/features/design-preview/`, `apps/web/tests/server/discussions-live-writing.spec.ts`, `apps/web/tests/server/discussions-without-live.spec.ts` (new).

1. **The reader's place**: at the end the thread follows new messages; elsewhere it stays, with a button "New messages" that leads there. Older messages above do not move what is read.
2. **The writer's text**, cursor, selection and an input method in progress stay through every kind of event.
3. **"Omar deleted this discussion."** above the field with its text.
4. **View**: the field goes, its text stays to be copied; edit or comment again brings both back.
5. **Polling** as the plan's Decisions say, ended as soon as a connection is there.
6. **A screen reader** hears one sentence for new messages of the open thread, not one for each.

## Steps

1. `git pull` on `feat/discussions-live-and-mails`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-03.4, RT-03.6 and RT-03.8 have Playwright tests on the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request is sent by a timer while the page is hidden or connected.
- Tick this part in README Status and rewrite README Handoff.
