# Part 6: Held to its word, and ready

## Goal

What the document says is what programs get, today and after 1.0.0.

## Read first

1. This plan's README and part 5's Handoff.
2. AP-11.3 and AP-11.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, OpenAPI.
4. The files the Code section names.

## Known facts

- `v1_get` in the server's tests already checks each answer it gets against the document: what is missing is that every listed code was met once by some test. Rust runs each test file as a program of its own, so a list in memory does not reach across them: a file in the target folder that a CI step reads afterwards does.
- `scripts/ci/stable-patch-fixtures.ts` finds the last stable release and passes when there is none: the same question, already answered once.
- A new CI job needs `bun scripts/ci/sync-required-checks.ts <pull request> --apply` once it has passed; a step in a job there is needs nothing.

## Code

Files: `crates/dbtablesketch-server/tests/common/` (the check of answers), `scripts/ci/openapi-breaks.ts`, `scripts/ci/openapi-breaks.test.ts` (new), `.github/workflows/ci.yml`, `CHANGELOG.md`, `docs/plans/09-core-interface.md`, `docs/plans/10-architecture.md`.

1. **Every answer** strictly: an unknown field, a missing one, another type or an unlisted code fails; a test of the check itself with one of each.
2. **Every listed code met**: written down by the tests, compared in a CI step.
3. **`openapi-breaks.ts`**: gone path, method, field, code or value, a changed type, something newly required; each with an example in its test, and additions that pass.
4. **The changelog**: what can be read, in which forms, how to ask for changes only, and the admin's limit.
5. **The docs** as it was built, and in Handoff what waits for `api-creating` and `proposals-server`, criterion by criterion.

## Steps

1. `git pull` on `feat/api-reading`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- AP-11.3 and AP-11.4 have tests that name them, and every criterion of Base has a test or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The sizes of the Docker image, the binary and all JavaScript are in Handoff.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
