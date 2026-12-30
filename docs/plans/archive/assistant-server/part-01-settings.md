# Part 1: The provider's settings

## Goal

An admin can say which provider is used, and its key never comes out again.

## Read first

1. This plan's README.
2. AI-01.1 to AI-01.3 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, Turning it on.
4. The assistant in `docs/plans/06-data-model.md`; row C2 of D24.
5. The files the Code section names.

## Known facts

- The email settings are the pattern (`crates/dbtablesketch-server/src/features/email/settings.rs`, `service.rs`): given by the environment or stored, `password_required` when the server changes, `problems`, the audit event that names fields (`changes_to`), and the password encrypted by `crates/dbtablesketch-server/src/infrastructure/instance_key.rs`.
- The variables stand in `crates/dbtablesketch-server/src/config.rs` with their description, which the docs and the settings test read.
- A changed kind or address without the key is 422 `key_required`; without a stored key nothing is asked.
- An address: `http` or `https`, a host, a port, a path; no user part, no query, no fragment. What a person agrees to later (AI-01.6) is its host with the port.

## Code

Files: `crates/dbtablesketch-server/migrations/` (both), `crates/dbtablesketch-server/src/features/assistant/` (new: `mod.rs`, `settings.rs`, `repository.rs`, `service.rs`, `dto.rs`, `handlers.rs`, `routes.rs`), the adapters in `crates/dbtablesketch-server/src/infrastructure/db/`, `crates/dbtablesketch-server/src/config.rs`, `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/src/features/instance/route_rules.rs`, `crates/dbtablesketch-server/tests/assistant_settings.rs`, `crates/dbtablesketch-server/tests/assistant_secrets.rs` (new).

1. **The tables** `assistant_settings` and `assistant_usage` as `06-data-model.md` has them.
2. **The settings** with their bounds and field errors; `messages_per_day` 1 to 10,000 or empty.
3. **`GET`, `PUT`** by row C2, `key_set`, `set_by_environment`, the audit event.
4. **Another instance key**: the server starts, the assistant counts as off, and `GET` says that the key is to be entered again.
5. **The key's places**: every answer, every table and the log at `trace` are searched for it.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/assistant_settings.rs` and `tests/assistant_secrets.rs` name AI-01.1 to AI-01.3 and pass on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `Debug` of every type that holds the key leaves it out.
- Tick this part in README Status and rewrite README Handoff.
