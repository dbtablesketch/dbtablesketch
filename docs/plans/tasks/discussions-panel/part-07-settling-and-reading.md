# Part 7: Settling and reading

## Goal

A thread can be settled and opened again, and is read when it was really seen.

## Read first

1. This plan's README and part 6's Handoff.
2. DS-03.5, DS-03.6 and DS-04 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- A thread is read once it is open, its newest message is in view and the page is visible: an `IntersectionObserver` on that message and `visibilitychange`, not the opening alone.
- One's own answer writes no mark (D11 of the server's plan), and the mark only goes up.
- Undo of Resolve is `PUT .../status` with `open`; Ctrl/Cmd+Z never does it.
- A resolved thread can be answered by somebody else a moment before: the server's answer has the status that holds.

## Code

Files: `apps/web/src/lib/features/discussions/thread-view.svelte`, `thread-state.svelte.ts`, `apps/web/src/lib/features/discussions/seen-messages.svelte.ts` (new), `apps/web/tests/server/discussions-settling.spec.ts`, `apps/web/tests/server/discussions-reading.spec.ts` (new).

1. **Resolve** keeps the thread open in the panel with Undo for 10 seconds; the Resolved tab has it with who and when; Reopen.
2. **An answer to a resolved thread** opens it, said before it is sent.
3. **`seen-messages.svelte.ts`**: sends the mark when the three conditions hold, once for a message, again after a failure at the next occasion, and never in a hidden tab.
4. **Mark all as read** with the count that was seen.
5. **Two people, two browsers of one of them**: read here is read there after the next reading.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-03.5, DS-04.1, DS-04.2 and DS-04.4 have Playwright tests on the server, with Ctrl/Cmd+Z tried after a Resolve.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No mark is sent for a thread that is only in the list.
- Tick this part in README Status and rewrite README Handoff.
