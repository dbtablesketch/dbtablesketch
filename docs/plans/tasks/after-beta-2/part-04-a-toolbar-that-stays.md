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
