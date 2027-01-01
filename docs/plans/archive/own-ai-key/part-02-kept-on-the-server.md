# Part 2: Kept on the server

## Goal

A key goes in and never comes out.

## Read first

1. This plan's README and part 1's Handoff.
2. AI-13 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D37 in `docs/plans/04-decisions.md`.
4. AI-01.1 to AI-01.3 in the same file, for the rules the instance's key follows.
5. The files the Code section names.

## Known facts

- `settings.rs`, `service.rs` and `dto.rs` in `crates/dbtablesketch-server/src/features/assistant/` do all this for the instance's key: `ProviderServer::encrypt_key` binds it to the kind and the address, `is_provider_key` and `is_model` judge the fields, `GivenAssistantSettings` is what the environment sets. Share them; do not write them a second time.
- The two public addresses are constants: the ones the admin's section offers today.
- A session is needed and a token of the API is not enough: row C3 of the route rules is that. `git grep -n "C3" -- crates/dbtablesketch-server/src` shows how a route says so, and a test goes through every route's rule.
- The migration takes the number after the newest on `develop`, for both databases. `ON DELETE CASCADE` deletes the key with the account; look whether the account's deletion on both databases runs with foreign keys on, as `assistant_usage` relies on.
- The audit events of the instance's settings show how a change of a secret is written (that it was set, never what). Here: set, changed, deleted, with the provider's name from the list, by the person themself.
- The list in the environment: one variable with JSON is hard to write; the settings file may hold a list of tables. Look at how `config.rs` reads a list today, and keep the rule of AI-01.3 that what the environment sets is shown and cannot be changed on the page.
- The open question of part 1 is decided (adviser): a person is told too when their provider's address begins with `http`, in one line in the section and beside the choice, since it is their key that travels unencrypted. The server answers for each entry of the list whether its address is encrypted (`GET /api/account/assistant-key`), never the address itself; part 4 shows it. Write it down as a decision.
- The modules of the WebAssembly core from CI (`da571397`) are in `apps/web/src/lib/core/wasm-modules/` now, which git ignores, so svelte-check and the tests that need the core run here.
- The laptop has three sessions at work: no cargo here but `cargo fmt`; CI compiles and tests the Rust. Read its errors before the next push, and push rarely.
- Begin with the check runs of `1b182f23`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/own_keys/` with `routes.rs`, `handlers.rs`, `service.rs`, `repository.rs`, `dto.rs` (new), `crates/dbtablesketch-server/src/features/assistant/settings.rs`, `service.rs`, `dto.rs`, both adapters in `crates/dbtablesketch-server/src/infrastructure/`, the migrations, `config.rs`, `crates/dbtablesketch-server/tests/own_ai_keys.rs`, `own_ai_key_secrets.rs` (new).

1. **`GET /api/account/assistant-key`**: the list to choose from (id, name, host), what is set (`provider`, `model`, `key_set`, `uses_instance`), why it rests if it does, and the last failure. **`PUT`** with those fields and an optional key; another provider without a key answers 422 `key_required`. **`DELETE`** answers 204, also when there is none, and works while own keys are off.
2. **The admin's part** of `GET` and `PUT /api/instance/assistant`: `own_keys_allowed`, true at first, and `own_key_addresses`, each checked by `provider_address_of`; how many people use an address, a number alone.
3. **Off or gone**: nothing is deleted, and `PUT` answers 409 with the reason while it is off.
4. **Tests.** Every answer of the server to this person, to an admin and to somebody else, the audit log's rows, the table's row and the log at `trace` are searched for the key and for its base64; the same for the answer to a wrong field. On both databases: deleting the account deletes the row.

## Steps

1. `git pull` on `feat/own-ai-key`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-13.1 and AI-13.2 have Rust tests that name them.
- The routes are in the test that goes through every rule.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No error message repeats a value that the person sent.
- Tick this part in README Status and rewrite README Handoff.
