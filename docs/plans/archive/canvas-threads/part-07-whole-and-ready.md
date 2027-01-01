# Part 7: Keyboard, the whole way, and ready

## Goal

Everybody can use it, and nothing of the discussions is worse than before.

## Read first

1. This plan's README and part 6's Handoff.
2. The Handoffs of parts 1 to 6 (`git log -p docs/plans/archive/canvas-threads/README.md`).
3. DS-02.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- Tab goes through the pins in view, as it goes through the badges (`badge-tab-step.ts`).
- The help page and the shortcuts sheet take their text from the registry.
- Work locally: do not push. No pull request is open, so no CI runs on it. The preview's drag, Connect to, right-click and D27 are part 8's, and so are the pull request, CI and `gh pr ready`: steps 4 and 5 below do not count here.
- The assistant's panel over its size comes from `feat/assistant-findings`, on which this branch stands, and is settled there. Leave it and its budget.
- The changelog has no line for canvas threads and `website/lib/landing/feature-comparison.ts` no row: both are this part's. A feature that no release has goes into `mergedAfter(...)` with the newest release.
- Run Prettier from the root of the repository only.

## Code

Files: `apps/web/tests/server/canvas-threads-keyboard.spec.ts`, `apps/web/tests/server/canvas-threads-whole.spec.ts` (new), `docs/plans/11-ui-architecture.md`, `docs/plans/09-core-interface.md`, `CHANGELOG.md`.

1. **By keyboard** from placing to resolving; axe on a pin, a bubble and the new field in both themes.
2. **The whole way**: one starts a thread on a table, a guest answers with a mention, the table moves, somebody resolves, the owner opens it again from the panel.
3. **The changelog's line** and the docs as it was built.
4. **Handoff**: criterion by criterion which test proves it, what the owner should look at, and D36's open choices with the place where each would be changed.

## Steps

1. `git pull` on `feat/canvas-threads`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The size of the first load is in Handoff, before and after.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
