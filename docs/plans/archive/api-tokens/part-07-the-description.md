# Part 7: The description

## Goal

The document says exactly what the router does.

## Read first

1. This plan's README and part 6's Handoff.
2. AP-11 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, OpenAPI.
4. The files the Code section names.

## Known facts

- `jsonschema` (MIT) is for the tests only; its license and those of what it brings go through the allow list (`deny.toml` or the CI job that reads it).
- The published schema of OpenAPI 3.1 is a JSON Schema of draft 2020-12 with `$dynamicRef`: a copy goes into the tests with its license notice, since CI has no network there.
- AP-11.3 (every answer against its schema) is `api-reading`'s, but a helper that checks one answer costs little here and finds mistakes in this document.
- The file goes into the binary with `include_str!` and counts for the Docker image's budget.
- Hold your first push until the jobs on the commit you start from have ended: the tests of parts 5 and 6 have no result yet, since each push cancelled the run before. Mend what they found in a commit of its own.
- Begin with the check runs of `6729ef26`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/openapi/v1.json` (new), `crates/dbtablesketch-server/src/features/api/` (the route), `crates/dbtablesketch-server/Cargo.toml` (dev-dependencies), `crates/dbtablesketch-server/tests/openapi_document.rs`, `crates/dbtablesketch-server/tests/fixtures/openapi-3.1/` (new), `docs/plans/09-core-interface.md`.

1. **The document**: the routes there are, the bearer token, the scope of each, every answer and code, examples with invented names.
2. **`GET /v1/openapi.json`**, without a token and also while the API is closed.
3. **Tests**: the bytes, the published schema, paths and methods both ways, the scope of each row, no address and nothing that looks like a token.
4. **The answers** of `v1_diagram.rs` and `v1_list.rs` against it, through one helper in `tests/common/`.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/openapi_document.rs` names AP-11.1 and AP-11.2.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Adding a route without a description fails a test: tried once by hand in a commit that is not pushed, or shown by a unit test.
- Tick this part in README Status and rewrite README Handoff.
