# Part 8: A real provider, and ready

## Goal

It works with a provider nobody here wrote.

## Read first

1. This plan's README and part 7's Handoff.
2. TM-08 and TM-10 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The `server-e2e` job and the `sql` job's containers in `.github/workflows/ci.yml`.
4. The files the Code section names.

## Known facts

- On 2026-12-28 the newest version of `quay.io/keycloak/keycloak` was 26.8.4; `start-dev --import-realm` reads a realm file.
- A job that is new has to go into the required checks (`scripts/ci/sync-required-checks.ts`); a step of `server e2e` does not. The adviser prefers the step.
- The issuer is a loopback address there, which TM-08.1 allows without `https`.
- Neither the server specs of part 6 nor any test of part 7 had a result at the handover: `settings-single-sign-on`, `single-sign-on-pages`, `single-sign-on-account` and the two preview specs run for the first time in the run of part 7's commit.
- The name of the server's fake provider is in `tests/server/fake-openid-provider.ts`; Keycloak only has to show what no fake can: a real discovery document, real keys and tokens, its own pages and its sign-out.
- `performance` has CV-25.4, which fails now and then on a slow runner: run it again once, never widen it.
- `live-editor` (#1213) may be merged into `develop` before this one: then the pull request conflicts. Merge develop in, and do what Handoff says for `live-editor` (`access_changes.tell(...)`, `can_change_access`, the two JavaScript sizes added up), with a Rust test for each `tell`.
- Begin with the check runs of `563f1c19`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/tests/server/real-provider/` (the realm file, `keycloak-steps.ts`), `apps/web/tests/server/single-sign-on-real-provider.spec.ts` (new), `.github/workflows/ci.yml`, `CHANGELOG.md`, `docs/plans/06-data-model.md`, `docs/plans/10-architecture.md`.

1. **The container** in CI, started once, with a realm of three people: in a group, in none, with an email that is not confirmed. Its passwords are made for the run.
2. **The way through**: first sign-in with an account made, with an invitation, connecting, a second sign-in, a group added and taken away, signing out there.
3. **Everything once more**: read each criterion of this plan against its test, and the pages against the preview.
4. **What the server says**: run a sign-in with the log at `trace` and look for every secret of it (a test).
5. **The changelog** for people who host and who draw; the pull request's description.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- TM-08.2 and TM-10's way through run against the container in CI, and the job's added time is in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Handoff says what `live-editor` or its follow-up has to know for RT-04.4.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
