# Part 8: Large diagrams, keyboard, and ready

## Goal

It holds for 2,000 tables and for a person without a mouse, and is ready to merge.

## Read first

1. This plan's README and part 7's Handoff.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The `performance` job's specs, for how a main-thread task is measured (`grep -rln "longtask" apps/web/tests`).
4. The files the Code section names.

## Known facts

- Bytes go to the worker by transfer, which empties them here: hand over copies only where the bytes are still needed, and look what a copy of 2,000 tables costs.
- The canvas after a merge of hundreds of objects: `import.apply` had the same problem, see how its result reaches the canvas in steps.
- No speed limit is widened: they are the owner's. A task over 50 ms is looked into.
- The landing page's comparison: a row in `website/lib/landing/feature-comparison.ts` (`differs` or its Browser group, wrapped in `mergedAfter` with 0.1.0-beta.4, or the newest release by then), since a server's diagrams meet live. The changelog gets a line. `docs/wiki/` stays as it is.
- Begin with the check runs of `a87d065b`; the handover commit is only local, so that this run goes on. It is the first run that shows parts 6 and 7 in a browser, so read it to its end before your first push: a push cancels it. Build what this part needs meanwhile.
- The known flakes are the README's, and RT-08.7 (`follow-speed.spec.ts`), AI-03.4 and PR-03.7 until `steady-speed` (#1503) is in develop: re-run such a job once.
- A rename in the diagram list that another open tab does not see (your Handoff names it) is older than this plan: leave it, the adviser notes it.
- `duplicate-relationship-lines` (#1534) counts on a few hundred bytes of `core.wasm` too. Keep the budget as it is unless this part needs more, and say the measured size in Handoff.
- Before `gh pr ready`: `gh pr view 1528 --json mergeable`, and merge develop in when it conflicts.

## Code

Files: `apps/web/tests/performance/merge.spec.ts` (new, beside the others there), `apps/web/tests/e2e/merge-keyboard.spec.ts`, `merge-whole-way.spec.ts` (new), `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`, `performance-budgets.json`.

1. **Two versions of the 2,000-table diagram**: 300 changes on each side and 60 conflicts, from Save to the saved file.
2. **The keyboard and a screen reader**: the focus on opening and after closing, each radio group with a name, what is read out after Merge; axe in both themes for the four states.
3. **The whole way**: a file changed in a text editor and in the app, merged, undone, saved again, opened in another browser context.
4. **In Handoff**, criterion by criterion, which test proves it, and the sizes of the modules.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- PG-19.9 has tests that name it, and no main-thread task is over 50 ms.
- axe finds nothing in the four states, in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `core.wasm` is within its budget, and when that was raised the numbers are in Handoff.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
