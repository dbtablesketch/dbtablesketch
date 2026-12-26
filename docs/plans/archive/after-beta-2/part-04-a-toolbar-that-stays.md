# Part 4: A group toolbar that stays

## Goal

The group's toolbar does not move under the pointer once it is open.

## Read first

1. This plan's README and part 2's Handoff.
2. Issue #1087, GR-05.1 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- In job 160420572250 the click on Delete group reached the empty canvas while the toolbar's place jumped by 49 px; the test failed twice in that run and passed in the next.
- The toolbar is in `apps/web/src/lib/features/canvas-ui/group-region.svelte` (`data-group-controls`), which both pages render; the real page's node is `features/canvas/nodes/group-region-node.svelte`.
- **First compare the speed**: read the `performance` job of this branch's newest commit (same app code as `b22e5ed4`). On `b22e5ed4` pans of 2,000 tables at 15% dropped 11 to 19%, against 0 to 3% in the two jobs before, on a runner whose core answers took 1.5 times as long. When the new job has a fast core (first reading about 640 ms) and pans still drop over 8%, the repair of part 3 slows them: find it, before the toolbar. Otherwise write one line with both numbers in Handoff and go on.
- This is the last part: it waits for every check on the head commit, then writes the description and runs `gh pr ready`. No AI names or trailers in it.
- The failing click is in job 160420572250 (`e2e (app 1/6)` of `83108503`); its log is kept as `~/prefetch/dbtablesketch/identity-and-switching/gr05.log`. The test is `canvas-behavior.spec.ts` GR-05.1 (`selectGroup`, then the button with `data-group-controls="sales"`, then Delete group in the toolbar).
- Find the cause from the code before changing anything: what places the toolbar (`group-region.svelte`), and what changes that place within about a second after it opens. Things to look at: the group's region growing or shrinking by a row, the Tables list or the status bar changing the canvas's size, a scroll into view by focus, the canvas moving to the selection.
- The look and the place at rest stay as they are on both pages; the pixel comparisons of groups say so. When the design preview itself moves the toolbar, mend it in the shared component, so both stay alike.
- The new test reads the place each frame for a second (`requestAnimationFrame` in the page) and compares; no fixed waits before a click.
- Sizes: 829,769 of 830,000 bytes; `totalGzipBytes` may go up to 832,000 at most when taking code out is not enough.
- Begin with the check runs of the branch's newest commit (the handover after `6a944082`; its push cancels the run of the one before).

## Code

Files: `apps/web/src/lib/features/canvas-ui/group-region.svelte` and what places its toolbar, `apps/web/tests/e2e/canvas-behavior.spec.ts` to find the test, a new small spec for the fix.

1. **Find what moves it**: a second placement after its first drawing, or the canvas moving to the selected group.
2. **Place it once**, on both pages, with the look as it is.
3. **A test** that reads the toolbar's place from opening it until one second later and finds it unchanged.
4. **The description** of the pull request.

## Steps

1. `git pull` on `feat/after-beta-2`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The toolbar's place is the same from its first frame on, tested on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The pixel comparisons of groups pass unchanged.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
