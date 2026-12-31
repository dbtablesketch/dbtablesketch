# Part 4: The bubble and the Threads tab

## Goal

A whole conversation happens on the canvas, with the right panel closed.

## Read first

1. This plan's README and part 3's Handoff.
2. DS-12, DS-03.5, DS-04 and DS-10 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D36 in `docs/plans/04-decisions.md`, The bubble.
4. The files the Code section names.

## Known facts

- `ThreadState` reads, writes and marks one thread, and `live-discussions.svelte.ts` tells it of events; `DiscussionsState` holds the one that the panel shows. The bubble and the panel can show the same thread: one state for both, and one mark as read.
- `whenSeen` (`apps/web/src/lib/features/discussions/seen-messages.ts`) watches the end of the newest message in what scrolls.
- The bubble moves with the canvas at every frame of a pan: by a transform, without measuring its content each time.
- The mention menu opens inside the bubble and must not be cut off by it.
- The code of the panel has a size budget of its own; the bubble shares its file or loads it.
- Checked by the adviser: a canvas thread that is stored goes through the same requests as a discussion, so the summary is read again after it. An answer of the summary that was on its way before that can still lack the new thread and take its pin away for a moment: see that an open bubble stays open over this.
- Work locally: do not push. The adviser pushes the branch after it has read a part; no pull request is open, so no CI runs on it.
- DS-11.4's "opened" with view gets its test here, with the bubble.
- This part needs no `cargo` command. Another session works on files that hold a diagram: leave the import and export dialogs alone.

## Code

Files: `apps/web/src/lib/features/canvas-threads/thread-bubble.svelte`, `apps/web/src/lib/features/canvas-threads/canvas-threads-tab.svelte`, `apps/web/src/lib/features/canvas-threads/open-canvas-thread.svelte.ts` (new), `apps/web/src/lib/features/discussions/thread-view.svelte`, `apps/web/src/lib/features/discussions/discussions-state.svelte.ts`, the size budgets, `apps/web/tests/server/canvas-threads-bubble.spec.ts`, `apps/web/tests/server/canvas-threads-live.spec.ts` (new).

1. **Open and close**: click, Enter, Esc, the button, the empty canvas, another pin; the focus goes back to the pin.
2. **Everything of a thread**: answers, mentions, changing and deleting, Resolve with its Undo, Copy link.
3. **Side by side** with the panel on the same thread.
4. **The Threads tab**: the discussions' list and state with the other half of the threads, its number of unread ones, View > Threads, a link to a canvas thread. In narrow windows six tabs have to fit.
5. **Two people**: an answer while one types, a resolve and a deletion while it is open.
6. **The attack texts**, and three window sizes with the tab for the narrow one.

## Steps

1. `git pull` on `feat/canvas-threads`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-12.1 to DS-12.6 have server tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The tests of the panel are unchanged and pass.
- Tick this part in README Status and rewrite README Handoff.
