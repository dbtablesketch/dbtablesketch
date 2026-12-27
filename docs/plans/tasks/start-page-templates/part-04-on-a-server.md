# Part 4: On a server

## Goal

A template is as easy on a server, and lands where the person wants it.

## Read first

1. This plan's README and part 3's Handoff.
2. TP-01 in `docs/plans/acceptance/07-platform.md` (`grep -n`; part 1 writes it).
3. DM-06.3 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `features/dashboard/dashboard-start-page.svelte` has `createOnServer`, `accountPlaces` and `ServerStorage.creatingIn(teamId)`; `account-place-field.svelte` is the question where.
- The dashboard shows one place at a time; Shared with me takes no new diagrams.
- `tests/server/dashboard-places.spec.ts` is a test with two teams.

## Code

Files: `apps/web/src/lib/features/dashboard/dashboard-start-page.svelte`, `apps/web/src/lib/features/templates/`, `apps/web/tests/server/dashboard-templates.spec.ts`, `CHANGELOG.md`.

1. **Who is in no team** gets the diagram in Personal with one click.
2. **Who is in a team** gets a small dialog with the template's name and Save in, the shown place chosen first, then Create.
3. **A team one was removed from** meanwhile and a server that cannot be reached show their problem and make nothing.
4. **D5 on a server** too, where `lastDiagramId` is kept under the server's own name.
5. **The description** of the pull request, with the sizes before and after and the plan's change (the gallery is dropped).

## Steps

1. `git pull` on `feat/start-page-templates`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- TP-01.7 has a Playwright test on the server build, with and without a team.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The changelog has one line for the templates and tools, written for users.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
