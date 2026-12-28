# Part 1: The provider and its settings

## Goal

An admin can name a provider, and the server has read its discovery document.

## Read first

1. This plan's README.
2. TM-08 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D25 in `docs/plans/04-decisions.md`, Secrets of the instance and Single sign-on.
4. SV-11.2 and SV-11.3 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/features/email/settings.rs`, `service.rs`, `dto.rs` and `handlers.rs` are the pattern: `StoredEmailSettings`, `GivenEmailSettings::field_names`, `SmtpServer::password_purpose`, `password_required`, `set_by_environment`.
- `crates/dbtablesketch-server/src/infrastructure/github_releases.rs` has the server's `hyper` client with `ring`; `instance_key.rs` encrypts.
- The tables are listed in `docs/plans/06-data-model.md`, Email, single sign-on and the audit log.
- Migration 0019, of `discussions-server`, is the newest on `develop`.
- The routes that need no session and show a diagram are one table, `PUBLIC_ROUTES`; those of this task show none and do not belong there.
- Every query that reads `password_hash` as text fails on null once an account can have none: `accounts/repository.rs` has it as `String`.

## Code

Files: `crates/dbtablesketch-server/src/features/single_sign_on/` (new: `mod.rs`, `settings.rs`, `settings_service.rs`, `provider.rs` with the port, `dto.rs`, `handlers.rs`, `routes.rs`), `crates/dbtablesketch-server/src/infrastructure/openid_provider.rs` (new), both `migrations/*/0020_single_sign_on.sql`, `config.rs`, `state.rs`, `crates/dbtablesketch-server/tests/common/fake_openid_provider.rs`, `crates/dbtablesketch-server/tests/single_sign_on_settings.rs` (new).

1. **The crate**: add it, measure the image and the build time, and record both. The image's budget goes up by its rule when needed.
2. **The migration**: `external_identities`, `sign_in_attempts`, `team_claim_values`; `users.password_hash` null-able (D5); `sessions.signed_in_with` and `signed_in_at`, with what today's sessions get; `team_members.is_from_provider`. A test migrates a filled database of the last release on both databases and finds every row again.
3. **The settings**: issuer, client id, secret, button name, `sso_creates_accounts`, the required claim with its value, `sso_groups_claim`, `sso_session_hours` (1 to 720), `password_sign_in`. `GET` and `PUT /api/instance/single-sign-on` as for email, and `DBTABLESKETCH_SSO_*`.
4. **Discovery** when saving: `issuer_unreachable`, `issuer_mismatch`, no `https`; nothing is saved then. Afterwards the document and the keys are kept for a while and read again when a key is unknown, but not more often than once a minute.
5. **A fake provider** for the tests: a real HTTP server on a loopback port that can sign anything, wrongly too.
6. **The audit event** of changed settings, without values.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-08.1 has its Rust tests, the secret's three places among them.
- The migration's test passes on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Changing the issuer or the client id without the secret answers `password_required`'s counterpart.
- Tick this part in README Status and rewrite README Handoff.
