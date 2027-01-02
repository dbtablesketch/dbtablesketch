# Part 2: Making and revoking

## Goal

A person makes a token with their password, sees it once, and can end it; a team's admins can end those that open their team.

## Read first

1. This plan's README and part 1's Handoff.
2. AP-01.1, AP-01.2 and AP-01.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The rights matrix, API (rows T1 to T6, C3, B5) in D24 of `docs/plans/04-decisions.md`.
4. AC-06.7 and SV-12.1 in the acceptance files.
5. The files the Code section names.

## Known facts

- `PersonCheckService::check` (`crates/dbtablesketch-server/src/features/accounts/person_check.rs`) does what AP-01.1 wants of the password, its count and TM-08.9's sign-in: use it, write nothing beside it.
- The notice is a variant of `AccountChange` in `crates/dbtablesketch-server/src/features/email/mail_text.rs`, sent as `features/accounts/security_notices.rs` sends the others.
- An audit event is an `AuditKind` (`crates/dbtablesketch-server/src/features/audit/kind.rs`), and the audit page needs a sentence for each kind (`grep -rn member_joined apps/web/src/lib/i18n`).
- Team routes have their rows in `crates/dbtablesketch-server/src/features/teams/route_rules.rs`; the rows and their tests fail for a route without one.
- The check of the fields comes before the password, as in AC-01.7, so nobody is locked out by a typing mistake in the name.
- `0.1.0-beta.3` is being made today from `develop` without this branch. Migration 0024 stays the next free number until something else is merged.
- Hold your first push until the jobs on the starting commit have ended, since they are the first run of part 1's tests on both databases.
- Begin with the check runs of `aa1546b8`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api_tokens/` (`dto.rs`, `handlers.rs`, `routes.rs`, `service.rs` new), `crates/dbtablesketch-server/src/features/teams/route_rules.rs`, `crates/dbtablesketch-server/src/features/audit/kind.rs`, `crates/dbtablesketch-server/src/features/email/mail_text.rs`, `crates/dbtablesketch-server/src/routes.rs`, `apps/web/src/lib/i18n/` (the audit's sentences), `crates/dbtablesketch-server/tests/api_tokens.rs`, `crates/dbtablesketch-server/tests/api_token_secrets.rs` (new), `docs/plans/09-core-interface.md`.

1. **`GET`, `POST /api/account/tokens`, `DELETE .../{token_id}`** with every refusal of AP-01.1, none of which stores anything.
2. **`GET /api/teams/{team_id}/tokens` and `DELETE`** for owners and admins, with the person's name of each token.
3. **Events**: a team's token a team event, a personal one an instance event, with name, scope and expiry.
4. **The notice** after a token was made, and none after a refusal.
5. **`api_token_secrets.rs`** as `audit_secrets.rs` does it: a token made, used and revoked, then every later answer, event, mail and log line at `trace` searched for the token and its hash.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/api_tokens.rs` and `tests/api_token_secrets.rs` name AP-01.1, AP-01.2 and AP-01.7 and pass on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Only the 201 has the token.
- Tick this part in README Status and rewrite README Handoff.
