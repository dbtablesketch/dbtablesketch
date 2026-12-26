# Part 10: The place switcher

## Goal

The dashboard shows one place at a time, and a new diagram lands where the person means it to.

## Read first

1. This plan's README and part 9's Handoff.
2. DM-06 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. The files the Code section names.

## Known facts

- `dashboard-state.svelte.ts` holds the list; New diagram, Make a copy and Save to account each make a diagram through the server storage.
- `Shared with me` appears only when it has something, which needs guests (the next task): build the place, test it with an inserted grant.

## Code

Files: `features/dashboard/`, `features/diagrams/` (`new-diagram-dialog.svelte`, `make-copy-dialog.svelte`, `save-to-account.ts`), `features/design-preview/`, `apps/web/tests/server/dashboard-places.spec.ts`, `CHANGELOG.md`.

1. **The switcher** with the place in the URL and the last one kept in the browser; Personal when it is gone.
2. **Where to save** in the three dialogs, only for a person in a team.
3. **A person without a team** sees the dashboard as before, but for New team in the switcher.
4. **Switch diagram** and the palette's Diagrams (NV-08, `features/diagrams/diagram-switch.ts`) list the place of the open diagram.
5. **Tests** with two teams: reload, Back, a team one was removed from.
6. **The description** of the pull request.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DM-06.1 and DM-06.3 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The dashboard with 2,000 diagrams is as fast as before (its performance test).
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
