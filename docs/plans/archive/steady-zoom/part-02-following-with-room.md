# Part 2: Following with room

## Goal

It is known from many runs, and not from one, whether RT-08.7 holds now.

## Read first

1. This plan's README and part 1's Handoff.
2. The sampling workflow as `steady-speed` had it: `git show c7dd6f18:.github/workflows/speed-samples.yml`.
3. Part 1's Handoff.
4. The files the Code section names.

## Known facts

- Nothing can be said from one run: the app before failed in 5 of 40 and in 7 of 32 repeats.
- The workflow builds the app before and after (`APP_BEFORE`) and measures both on the same runner, which took about an hour with eight runners. CI is full today: four runners with six repeats each, started once, when the longest queue is over.
- A push that changes more than `docs/` starts it again: write the docs in a commit of their own.
- Prepare the sampling workflow, commit it and **do not push yet**: the run on `7eb8bdae` has the counts that part 1 owes, and CI is full with the branches that merge before this one. Read `performance` of that run first. When it has ended, mend what it shows, then push the workflow once. If it is still queued when everything is prepared, end the part as "prepared, not pushed" and say so in Handoff; the adviser pushes when the queue is shorter.
- Look at the one styling that is left 200 ms after the zoom stands still, as the Handoff says: the resting number can stand in a style rule that only the dots match. Do it now if it is small, since the samples then measure the final app.
- Begin with the check runs of `7eb8bdae`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `.github/workflows/speed-samples.yml` (temporary, on this branch only), `scripts/ci/workflow-gates.test.ts` as `steady-speed` had it while the workflow was there.

1. **The workflow** for RT-08.7 and the two pans of PF-01.5 with 500 tables, before and after.
2. **The table** in Handoff: attempts over 50 ms, the longest task, dropped frames, repeats that failed, for each app and processor.
3. **If RT-08.7 still fails**: what its long frames are made of now, and the next cause mended when it is in this task's files; else named.

## Steps

1. `git pull` on `fix/steady-zoom`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Handoff has the table of at least 24 repeats of each app.
- RT-08.7 failed in none of the repeats after the change, or Handoff names what is left with its numbers.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
