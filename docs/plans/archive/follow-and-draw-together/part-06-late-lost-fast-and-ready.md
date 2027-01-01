# Part 6: Late, lost, fast, and ready

## Goal

Drawing together holds with many people and a bad network, and the pull request is ready.

## Read first

1. This plan's README and part 5's Handoff.
2. RT-08 and RT-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Part 5's Handoff.
4. The files the Code section names.

## Known facts

- `presence-lost-network.spec.ts` cuts the network and waits for RT-02.8's 60 seconds; `presence-crowd-steps.ts` makes many people.
- A connection that comes back joins as a new one: its drawings are sent whole again, and the old ones have to be gone by then, or they are there twice.
- `website/lib/landing/feature-comparison.ts` gets a row for each of the two, under `onServer`, in `mergedAfter("<newest release>", ...)`.
- `docs/wiki/` stays as it is. The plan `guided-tour` comes later and needs nothing of this.
- First, a small one: in a hidden tab the browser gives no frames, so `#dropFinished` in `shared-drawings.svelte.ts` never runs and the laser trail of somebody who keeps pointing grows by ten places a second. Leave out in `#withLaser` what is older than `laserTrailLifetime`, with a test without frames.
- Too many drawings have no test from the app against the real server (part 5's Handoff): one here, with the message, and that it goes after something is erased.
- Look at part 1 to 5's Handoff for what nobody has looked at yet, and list it for the owner in the description.
- **This part ends locally**: no push, no pull request, no `gh pr ready`. Write the pull request's description to `~/prefetch/dbtablesketch/follow-and-draw-together/body.md` (test plan as plain bullets, `#1446` and `#1447`, no "Closes"), tick the part and list in Handoff, by file, every test of the whole plan that has not run. The adviser opens the pull request once there are runners.
- The newest release is `0.1.0-beta.3`, for `mergedAfter` in `feature-comparison.ts`. The `CHANGELOG.md` line of part 5 may be all that is needed: read what is there first.
- The other session works on the assistant's panel and the badges. Leave those alone.

## Code

Files: `apps/web/tests/server/draw-together-late.spec.ts`, `draw-together-lost-network.spec.ts`, `apps/web/tests/performance/draw-together-speed.spec.ts` (new), `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`, `docs/plans/11-ui-architecture.md`.

1. **Late and lost** (RT-09.3): who starts later, a toggle turned off, a closed tab, a network that is gone and comes back.
2. **The speed** (RT-09.8): five people who draw at the same time on the 500-table diagram, made like `presence-speed.spec.ts`.
3. **The whole way** by keyboard: follow, the leader presents, share, draw, stop; axe in both themes; a text that looks like HTML.
4. **Preview and editor** side by side for all of it (CV-19).
5. **The description** of the pull request, every check read, `gh pr ready`.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Each criterion of RT-08 and RT-09 has a passing test that names it, listed in Handoff.
- `firstLoadGzipBytes` holds without a change of its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The static build has none of it (a test looks for a mark).
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
