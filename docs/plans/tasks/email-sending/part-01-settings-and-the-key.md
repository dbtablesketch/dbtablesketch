# Part 1: Settings and the key

## Goal

An admin's email settings are stored without the password ever being readable.

## Read first

1. This plan's README.
2. SV-11 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. Secrets of the instance and Email in D25 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- `instance_settings` holds one row per key with its value as JSON text, and `setting_values` leaves out a stored key that the registry in `features/instance/settings.rs` does not have. So one row `email` needs no migration and never shows in `GET /api/instance/settings`.
- `require_admin` in `features/instance/service.rs` answers 403; settings come from flags, environment and file in `src/config.rs`, where `redacted_database_address` shows how a secret stays out of what is printed.
- `AppState.public_url` is an `Option`.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `crates/dbtablesketch-server/src/config.rs`, `crates/dbtablesketch-server/src/infrastructure/instance_key.rs`, a new `crates/dbtablesketch-server/src/features/email/` (`mod.rs`, `routes.rs`, `handlers.rs`, `service.rs`, `dto.rs`), `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/tests/email_settings.rs`.

1. **The crates** of D2 and D3 in the README, the license check of CI and the size of the binary; numbers into Handoff.
2. **The instance key**: 32 bytes from `DBTABLESKETCH_SECRET_KEY`, else the file `secret.key` in the data folder, made once (`create_new`, mode 0600 on Unix, so two starts at once cannot make two). A key that cannot be read as 32 bytes stops the start with a message that does not hold it.
3. **Encryption**: a new random nonce for each save, stored beside the ciphertext; the setting's name as the associated data. A password that does not decrypt counts as not entered: email is off and the answer says so.
4. **`GET` and `PUT /api/instance/email`** with every refusal of SV-11.1 to SV-11.3 (`public_url_required`, `password_required`, `set_by_environment`, field errors, `insecure_sign_in` of SV-11.5).
5. **`DBTABLESKETCH_SMTP_*`** win over the page and are named in the answer as set by the environment.

## Steps

1. `git pull` on `feat/email-sending`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SV-11.1, SV-11.2 and SV-11.3 have Rust tests; the one for SV-11.2 reads the answers, the log at `trace` and the table.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A type that holds a secret has a `Debug` of its own.
- Tick this part in README Status and rewrite README Handoff.
