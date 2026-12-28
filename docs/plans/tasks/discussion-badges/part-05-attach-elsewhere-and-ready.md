# Part 5: Attach elsewhere, and ready

## Goal

A discussion that lost its table finds another home.

## Read first

1. This plan's README and part 4's Handoff.
2. DS-05.3 and DS-05.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `PUT .../discussions/{thread_id}/anchor` is there and keeps messages, status and marks (DS-05.4).
- Drawing a relationship and the presentation's pen are modes of the canvas already: see how Esc and the cursor work there, and that Esc does only one thing. `apps/web/src/lib/features/tables-panel/` lists tables and groups; notes are on the canvas alone, so by keyboard they are reached there.
- With comment one may attach (D27), though the canvas is read-only then: selecting works there.
- Nobody has seen the badges on the real canvas, and no server binary is built on the laptop: let one server e2e test take a full page picture at 100%, 50% and 25% zoom, with badges on a table, a group and a note and with the mode of this part, and keep them in what the job uploads (`ci.yml` says when it uploads; when it does so only after a failure, attach them in a way that needs no change of the required checks). Download them, look at them, and say in Handoff what you saw.
- `develop` has the fold of `discussions-panel` and the criteria up to 1.0.0 by now: merge it in before your first push. `docs/plans/acceptance/` stays as it is there; the adviser ticks.
- This is the last part: begin with the results of part 4's tests, wait for every check on the head commit, write the pull request's description and run `gh pr ready`.
- Begin with the check runs of `fa66a788`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/discussions/attach-mode.svelte.ts` (new, with a Vitest file), `apps/web/src/lib/features/discussions/thread-view.svelte`, `apps/web/src/lib/features/canvas/canvas-view.svelte`, `apps/web/src/lib/features/tables-panel/`, `apps/web/src/lib/features/design-preview/`, `apps/web/tests/server/discussions-attaching.spec.ts` (new), `CHANGELOG.md`, `docs/plans/11-ui-architecture.md`.

1. **The thread's menu**: Attach to another object and, but for one on the whole diagram, Detach.
2. **The mode**: a line above the canvas with Cancel, a cursor that says it, one click or Enter on a table, group or note in the canvas or the list; a line, a column and the empty canvas do nothing; Esc cancels. The view Code changes to the canvas first.
3. **An object that goes** while somebody chooses, a lowered level and a lost connection each end it with a sentence.
4. **The badges** of both objects follow at once.
5. **The whole way** in one test: a table with an unread thread is deleted, the thread attached to a group by keyboard, resolved, and its badge is gone.
6. **A line in the changelog**, and `11-ui-architecture.md` as it was built.

## Steps

1. `git pull` on `feat/discussion-badges`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DS-05.3 has Playwright tests on the server, with the mouse, by keyboard and with comment alone.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every criterion of Base has a test that names it, or stands in Handoff as open.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
