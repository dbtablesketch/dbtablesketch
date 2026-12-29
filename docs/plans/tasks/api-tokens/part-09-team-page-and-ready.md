# Part 9: The team's page, and ready

## Goal

A team's admins see who can reach their diagrams by a program, and the task is whole.

## Read first

1. This plan's README and part 8's Handoff.
2. AP-01.7 and AP-01.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `apps/web/src/routes/settings/teams/[teamId]/audit/` and `groups/` are pages of a team with the same frame and rights.
- A member who is no admin gets no link to it and a 403 from the server: what the other pages show then is the pattern.

## Code

Files: `apps/web/src/lib/features/api-tokens/` (the team's list), `apps/web/src/routes/settings/teams/[teamId]/tokens/`, the preview's team pages, `apps/web/tests/server/settings-team-tokens.spec.ts`, `apps/web/tests/server/api-tokens-whole.spec.ts` (new), `CHANGELOG.md`, `docs/plans/09-core-interface.md`, `docs/plans/06-data-model.md`, `docs/plans/11-ui-architecture.md`.

1. **The team's list** with whose token each is, and Revoke.
2. **The whole way**: a token made on the page lists and reads a diagram at `/v1`; revoked on the team's page by another admin it answers 401; the audit log has both.
3. **The changelog**: what a token is, where it is made, the routes there are, and how an admin turns the API off.
4. **The docs** as it was built, with what waits for a later task in Handoff, criterion by criterion.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- AP-01.7's page has a Playwright test, and every criterion of Base has a test that names it, or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The sizes of all JavaScript, the Docker image and the binary are in Handoff.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
