# Part 3: A review that follows does less

## Goal

Opening a review of 200 changed tables among 2,000 and following ten changes a second has no task over 50 ms in any sample.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/archive/proposals-panel/README.md`, only the lines with PR-03.7 (`grep -n`).
3. The files the Code section names.

## Known facts

- Each review reads whole documents: `compareReviewedPatch` in `reviewed-changes.ts` parses the base once and the answer twice, and `draw` in `change-review.svelte` writes the document as JSON again and opens it in the session the review draws from. While somebody else changes the diagram, the next review is drawn as soon as the last one is.
- The steps are separate tasks already (`nextTask`). What is left is the length of each step and the garbage of all of them.
- In the second attempt of `perf-1498.txt` (from line 1898 on) `Worker.onmessage` had 313 ms in 7 frames while following, and a timer 133 ms in 4.

## Code

Files: `apps/web/src/lib/features/change-review/reviewed-changes.ts`, `change-review.svelte`, `apps/web/src/lib/features/proposals/` (what asks for the review again), `apps/web/src/lib/state/core-session.svelte.ts` (`reviewPatch`), `docs/plans/09-core-interface.md` if a message changes.

Begin with part 1's table. Then, each only when the numbers ask for it:

1. **Not more often than one can read**: a review that follows is asked for again at most so many times a second, with the newest state always drawn at the end. The time a person waits for their own click stays as it is.
2. **The bytes go through**: what the core wrote is opened in the review's session as it is, without a parse and a write in the page, when nothing removed has to be put back; else the core that has both sides writes the drawn document.
3. **What did not change is not read again**: the base's document is kept while its bytes are the same, and the answer is parsed once and only what `putBackRemoved` changes is copied.
4. A step that is still long is cut in two at a table's border.

## Steps

1. `git pull` on `feat/steady-speed`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-03.7 passes in all 24 repeats of the sampling job, and Handoff has the longest task of each of its three reports.
- The last change of somebody else is always in the review that stays (a test names PR-03.6 or PR-03.7).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
