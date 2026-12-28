# Part 1: REST API

## Goal

Somebody with a token can read and create diagrams, and a test proves what each token may not.

## Read first

1. This plan's README.
2. AP in `docs/plans/02-feature-inventory.md` (`grep -n`).
3. D24 (the rights matrix) in `docs/plans/04-decisions.md`.
4. SV-01, SV-04, SV-10 and SV-12 in `docs/plans/acceptance/07-platform.md`.
5. `docs/plans/10-architecture.md`, the server's part.
6. The files the Code section names.

## Known facts

- The editor's own routes are `/api/...` with a cookie session, one `AppError` and stable codes, a table of rights for every route and an origin check on writes; `/v1` is another door with a bearer token to the same services.
- A diagram lives at a person or in a team, with levels none, view, comment, edit; suspending an account ends its sessions.
- Markdown for AI is built (EX-10), SQL and DBML import run in the core, entity tags exist for shared diagrams (SH-03.6), and changes are ordered batches (D26).
- Types come from Rust by `ts-rs`: an OpenAPI document can come from a crate or be written by hand and checked against the answers. Decide by license, size and upkeep.

## Code

Files: `docs/plans/acceptance/06-ai-api.md` (new, named in the acceptance README), `docs/plans/acceptance/README.md`, `docs/plans/04-decisions.md`, `06-data-model.md` (the token's table), `11-ui-architecture.md` (the page for tokens), `02-feature-inventory.md`.

1. **Tokens**: making, showing once, only a hash stored, scope, place, expiry, revoking, last use, what suspending, a lost membership and a deleted team do; the audit's events; a prefix that secret scanners can find.
2. **Which level** each route needs, as rows of D24; the answer for a diagram one cannot see.
3. **Reading**: the list with its cursor, a diagram, its schema as JSON and Markdown, the whole document.
4. **Creating**: from SQL, DBML or JSON, the limits, sent twice, what import cannot read. Decide whether anything needs a 202 with the core this fast.
5. **The outside**: envelope, codes, entity tags, rate limits with their headers (which are on, since limits are off by default), CORS, versions.
6. **OpenAPI 3.1**: where it is served and the test that compares it with real answers.

## Steps

1. `git pull` on `docs/phase-4-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-01 to AP-06 and AP-08 to AP-11 have criteria and rows in the status table.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every route has a criterion for a token without the scope, without the level, expired and revoked.
- Tick this part in README Status and rewrite README Handoff.
