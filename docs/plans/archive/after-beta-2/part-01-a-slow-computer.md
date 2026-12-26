# Part 1: Typing measured on a slow computer

## Goal

The pause of a slow computer is measured the same way in every run, and what fills it is named.

## Read first

1. This plan's README.
2. Issue #1079 with its last comment, CM-03.6 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. Part 1's lines of the Handoff in `docs/plans/archive/identity-and-switching/README.md`, with its D3.
4. The files the Code section names.

## Known facts

- This part measures, so it waits for the `performance` job of its own pushes and reads its log; it need not wait for the other checks (adviser, 2026-12-26).
- On `c79c40bb` (job 160626182440) both pages had a task of 71 ms after `_long`. 61 ms of the first are in the frame callback of `state/after-frame.ts`, which only starts a timer, so the time is probably not in our code. Not proven: the browser collecting memory.
- `git show 60b67978:apps/web/tests/performance/code-typing-speed.spec.ts` has the tracing that part 1 of `identity-and-switching` used and took out again: `describeTrace` lists every long task with what is in it.
- Playwright runs only in CI. A push to the branch runs `performance` in about 8 minutes, so put several questions into one run.

## Code

Files: `apps/web/tests/performance/code-typing-speed.spec.ts`, only to measure.

1. **Bring the tracing back** from `60b67978`, with the categories of memory collection (`v8`, `disabled-by-default-v8.gc`, `blink_gc`), and print the name and length of each collection inside a task over 25 ms.
2. **A page with `Emulation.setCPUThrottlingRate` 2** (`context.newCDPSession(page)`) beside the usual one, three pages each. Compare its tasks with the 71 ms of the slow runner.
3. **What is thrown away**: what the page creates between `typing _long` and the end of the drawing (nodes and edges of Svelte Flow, `showPart`'s copies in `canvas-view.svelte`, answers of the core), by a sampling heap profile or by counting.
4. **Write the table** of causes with their milliseconds into Handoff. Change nothing in the app yet.

## Steps

1. `git pull` on `feat/after-beta-2`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Handoff names what fills the longest task on the slowed page, with numbers from at least three pages, and says what of it is ours.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The app's own files are as they were.
- Tick this part in README Status and rewrite README Handoff.
