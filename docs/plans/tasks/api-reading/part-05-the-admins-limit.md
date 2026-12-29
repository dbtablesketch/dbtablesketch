# Part 5: The admin's limit

## Goal

An admin can keep one program from taking the server for itself.

## Read first

1. This plan's README and part 4's Handoff.
2. AP-10.3 and AP-10.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. SV-05.2 to SV-05.5 in `docs/plans/acceptance/07-platform.md`, SV-04.12 there too.
4. The files the Code section names.

## Known facts

- `api_open` is the last setting that was added: `crates/dbtablesketch-server/src/features/instance/settings.rs`, the client and the section of the settings page in `apps/web/src/lib/features/settings/`, with `number-setting-field.svelte` for a number; how an empty number is stored, look at those there are.
- `refuse_while_closed` and `require_token` are layers on each route with a token (`crates/dbtablesketch-server/src/features/api/route_rules.rs`); the last layer is the first to see a request. The limit needs the token's id when the token works, and the client address (`crates/dbtablesketch-server/src/features/auth/client_address.rs`) when it does not.
- An answer is 304, 401, 403, 404, 422 or 429 as well: the headers stand on every counted one. `/v1/openapi.json` needs no token; whether it counts, decide and write it down.
- The counts are in memory and are forgotten with a restart; the setting may change while a window runs.
- The server tests of parts 3 and 4 were never seen passing: hold this part's first push until `rust` (ubuntu), `server tests (PostgreSQL 15)`, `server e2e` and `docker image` on the starting commit have ended, and mend what failed there in a commit of its own.
- Decided (the adviser): `/v1/openapi.json` is not counted and carries no `X-RateLimit-` header, since it needs no token and answers while the API is closed too. A request refused by `api_closed` is not counted either: nothing was done for it. A refused token (401) counts for its client address before the token is looked up, so that guessing tokens is slowed too.
- The count for a working token is by the token's id, so making a second token gives a second count (AP-10.4 says "each token has its own count").
- The memory of the counts is bounded: windows that ended are dropped at the latest when a new minute begins, not at every request.
- The text of the setting says what it is for, and that empty means no limit.
- Begin with the check runs of `455a4db9`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api/request_limit.rs` (new), `crates/dbtablesketch-server/src/features/api/route_rules.rs`, `crates/dbtablesketch-server/src/features/instance/settings.rs`, `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/src/error.rs`, `apps/web/src/lib/features/settings/`, `apps/web/src/lib/i18n/`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_request_limit.rs` (new), `apps/web/tests/server/settings-api.spec.ts`.

1. **The setting**: empty, or 1 to 100000, with its field error.
2. **The count**: one number and the window's end for each key, old keys removed now and then and not at every request.
3. **The layer** with its three headers, 429 `rate_limited` with `Retry-After`, and nothing done behind it.
4. **Tests** with the fake clock: off and 1000 requests, on, the last allowed and the first refused, the next window, two tokens, no token, `/api` untouched.
5. **The field** on the settings page, with its Playwright test.

## Steps

1. `git pull` on `feat/api-reading`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-10.3 and AP-10.4 have Rust tests that name them, on both databases, and the field has a Playwright test.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- With the setting empty no `X-RateLimit-` header is on any answer.
- Tick this part in README Status and rewrite README Handoff.
