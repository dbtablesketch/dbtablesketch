# Part 8: Long answers and the day's limit

## Goal

A schema of 200 tables arrives as one suggestion, and a person knows how it goes.

## Read first

1. This plan's README and part 7's Handoff.
2. AI-03.4, AI-03.5 and AI-11.6 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The server sends the counts of each part as it was checked; the browser adds nothing up by itself.
- Continue sends the parts so far: with 10 MB of them the request is large, so look at what the route takes.
- A list that grows while a person reads an older message stays where it is, and follows the end only when the end was in view.
- Text comes in many small pieces: draw at most once in a frame, and no task over 50 ms with an answer of 128,000 tokens.
- The storing of part 7 belongs to what this part measures: while an answer runs, all whole parts so far are made into one JSON text on the main thread each time a part more is there, with those of a Continue in front of them. Measure the longest task with it, on an answer of 200 tables and on a Continue with much before it, and store less often or only what is new when a task gets longer than 50 ms.
- Part 7's first CI run began at 10:38. Its browser tests have never run, so do not push before the jobs `js` and `server e2e` on the starting commit have ended.
- For part 10, write it into Handoff if you do not do it: a diagram that somebody else deleted, or that the person has no access to any more, answers 404 when it is opened. The editor could forget its chat there, which closes the first gap under "Not covered".
- Begin with the check runs of `085e3ff8`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/assistant/assistant-panel.svelte`, `apps/web/src/lib/features/assistant/answer-progress.svelte` (new), `apps/web/src/lib/features/assistant/assistant-chat-state.svelte.ts`, `apps/web/tests/server/assistant-long-answers.spec.ts` (new).

1. **"24 tables so far"** while it runs, and one suggestion of 200 tables at the end, applied and undone as one step.
2. **"The answer was cut off."** with Continue, twice in a row.
3. **What is left today**, and the limit with when it ends.
4. **Scrolling and drawing** of a long answer.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-03.4, AI-03.5 and AI-11.6 have server tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The time of the longest task is measured in CI and stands in Handoff.
- Tick this part in README Status and rewrite README Handoff.
