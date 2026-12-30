# Part 2: Requests and state

## Goal

The panel can read and decide, and is right about what it shows when somebody else was faster.

## Read first

1. This plan's README and part 1's Handoff.
2. PR-02.1, PR-04.5 to PR-04.7, PR-06 and PR-07.1 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The routes in `docs/plans/archive/proposals-server/README.md`, Handoff.
4. The files the Code section names.

## Known facts

- The clients of the server are in `apps/web/src/lib/server-api/`, each checks the form of an answer; `discussions-state.svelte.ts` and `thread-list-pages.ts` read 50 at a time.
- 409 `proposal_closed` says the state, who and when: the row and the head take it from there and a notice says it.
- Once the access ended or another account signed in, the panel reads and writes nothing by itself (D15 of `discussions-panel`).
- Begin with the check runs of `810e4b43`: the tests of part 1 run there for the first time, and the pictures come from there. This handover commit is only local, so that the run goes on. The queue is long: build this part first, look then, fix what failed in a commit of its own, and push once. When its `server e2e` jobs have not ended when you are done, wait for them in a background shell, so that the pictures are there.
- When the pictures are there, look at them yourself (`gh run download`, the artifacts of `server e2e`): the list, each head, the dialog, a small window and a phone, in both themes. Write in Handoff what you saw, and mend what looks wrong.
- The routes, their answers and their refusals in order are in `docs/plans/archive/proposals-server/README.md`, Handoff, "For `proposals-panel`". `open_count` comes with the list, also for the closed one.
- The number on the tab has to follow an expiry too (part 1 left it to the state): the panel and the badge must not disagree.
- A decision whose answer was lost (the network) is not sent again by itself: read the proposal again and show what is true.
- Begin with the check runs of `810e4b43`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/server-api/proposals-client.ts` and its test, `apps/web/src/lib/features/proposals/proposals-state.svelte.ts`, `apps/web/src/lib/features/proposals/proposal-rights.ts` and their tests (new).

1. **The client**: list, one, decline, reopen, delete, apply, with their errors as types.
2. **The state**: the two tabs with their pages, the open proposal, one write at a time, the number of open ones.
3. **The rights** by level: view reads, comment deletes its own, edit decides.
4. **Somebody was faster**: each write answered with 409 or 404.

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Vitest names PR-02.1 and PR-04.7 for each case.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A lost answer never makes a second decision.
- Tick this part in README Status and rewrite README Handoff.
