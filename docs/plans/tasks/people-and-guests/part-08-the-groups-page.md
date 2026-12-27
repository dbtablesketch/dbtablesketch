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
- **Fix first, in a commit of its own (`fix:[#170] ...`)**: `/invite` keeps the invitation's token in the history entry. `openLink` in `features/teams/invitation-start-page.svelte` calls SvelteKit's `replaceState`, which keeps the page's old address, and so the token, in `history.state`. `email-sending` met the same on `/reset-password` and solved it with `goto(..., { replaceState: true, reset: false })`: copy `openLink` of `features/accounts/reset-password-start-page.svelte` and the test helper `placesKeeping` of `tests/server/password-reset.spec.ts` (both on `develop` now). Mind that `goto` runs `openLink` again without a hash, and that here the token stays in session storage on purpose until it is used or declined. Test both kinds of invitation: no token in `history.state` after the page opened, after a pasted second link, and nowhere after accepting. A changelog line is not needed, since teams are not in a release yet.
- **`email-sending` is merged** (#1137). Merge `develop` in at the start of this part, not at its end: conflicts are likely in `CHANGELOG.md`, `performance-budgets.json`, `tests/guards.rs`, `tests/common/mod.rs`, `state.rs` and `scripts/ci/server-tests-on-both-databases.ts`; keep both sides. For `totalGzipBytes` measure the merged build and set the budget once, with the groups page in it; `develop` has 920,000 and this branch 930,000, and both tasks added code.
- `GET /api/instance/public` has a new field `email_on`; the guest test that lists the other `GET`s of the API gets the new ones of `email-sending` (`/api/instance/email`: 403 for a guest).
- The check runs of `345aea9a` (corrected by the adviser, 2026-12-27): `server e2e`, `rust`, `js`, `performance` and PostgreSQL 15 were still running and the nine e2e shards had not started, so none of part 7's browser tests had a result yet.
- CI keeps pictures only where a test takes them. Take one each of Manage access with guests, `/invite` for a diagram and the groups page, on a laptop and a phone, in the way of `start-page` in the e2e tests, and look at them before `gh pr ready`.
- `server e2e` took over 23 minutes on `58f92f8a` where 13 is usual. Read its time on this part's run; when it is slow again, find out why (which tests, or the runner) and write it into Handoff.
- Begin with the check runs of `345aea9a`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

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
