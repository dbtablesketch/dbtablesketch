# Part 8: The groups page

## Goal

An owner or admin runs the team's groups from one page.

## Read first

1. This plan's README and part 7's Handoff.
2. TM-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `/settings/teams/[teamId]` is `features/teams/team-settings.svelte` with its state beside it; a refusal `forbidden`, `not_found` closes the dialog and reads the team again.
- Everyone is built in: only its default level can change.

## Code

Files: `apps/web/src/routes/settings/teams/[teamId]/groups/`, `apps/web/src/lib/features/teams/`, `apps/web/src/lib/server-api/teams-client.ts`, `apps/web/src/lib/features/design-preview/`, `apps/web/tests/server/team-groups.spec.ts`, `CHANGELOG.md`.

1. **The page**: each group with its members and default level; New group, rename, members, Delete, which says how many diagrams the group has access to and asks first.
2. **The default level** says that it holds for diagrams made from now on. A member sees the groups without the controls.
3. **The preview** at `/design-preview/teams/groups`; keyboard, axe, 360 px, both themes.
4. **The changelog** gets its lines for the whole task, and `11-ui-architecture.md` its routes.
5. **The last part**: merge `develop` in when it has moved, look at the CI pictures of the new screens, write the pull request's description with the sizes, wait for every check, then `gh pr ready`.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- TM-05.6 has its Playwright test.
- Every check on the head commit has passed and the pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every criterion of this plan has a test that names it (`bun scripts/acceptance.ts`).
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
