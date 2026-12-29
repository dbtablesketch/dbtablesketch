# Part 1: Stored tokens

## Goal

A token exists as a hash, and disappears with its person or their place in the team.

## Read first

1. This plan's README.
2. AP-01 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, Tokens.
4. `api_tokens` in `docs/plans/06-data-model.md`.
5. The files the Code section names.

## Known facts

- The newest migration on develop is `0023_discussion_reply_mails` (2026-12-29), so this one is 0024.
- `release-upgrades` (#1300) runs beside this task and works in `scripts/release/`, `scripts/ci/changes.ts` and `.github/workflows/`: leave those alone.
- `features/embeds/embed_token.rs` and `infrastructure/db/*/embed_tokens.rs` are the closest pattern: random bytes, a hash, a port, two databases.
- The membership is `team_members` with `team_id` and `user_id`: a foreign key over both with `ON DELETE CASCADE` ends the tokens of whoever leaves, however they leave. A personal token has no `team_id`, so that key does not apply to it; check that both databases treat a null in it so, and that SQLite has foreign keys on.
- Suspending ends sessions in one transaction (`grep -rn suspended crates/dbtablesketch-server/src/infrastructure/db`): the tokens go there too. Deleting an account goes through `account_deletion.rs`.
- Migrations are numbered pairs in `crates/dbtablesketch-server/migrations/sqlite` and `postgres`.

## Code

Files: `crates/dbtablesketch-server/migrations/` (both), `crates/dbtablesketch-server/src/features/api_tokens/` (new: `mod.rs`, `api_token.rs`, `repository.rs`), `crates/dbtablesketch-server/src/infrastructure/db/api_token_sql.rs`, `sqlite/api_tokens.rs`, `postgres/api_tokens.rs` (new), `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/tests/api_token_store.rs` (new).

1. **`api_token.rs`**: 32 random bytes, `dbts_pat_` and 64 hexadecimal digits, its SHA-256 and last 4 characters; a type for the plain token whose `Debug` shows nothing; a parser that takes exactly this form.
2. **The table** as the data model has it, with an index for the hash, for a person's and for a team's list.
3. **The port**: store, find by hash with the person and what the rules of part 5 need, list a person's, list a team's, revoke one's own, revoke a team's, note a use, delete what expired 30 days ago.
4. **Suspending** deletes them in its transaction.
5. **Tests**: each way a token goes (left, removed, team deleted, suspended, account deleted) and that joining or unsuspending brings none back; two tokens of one name are fine.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/api_token_store.rs` names AP-01.2 and AP-01.6 and passes on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No query selects the hash into something that is answered or logged.
- Tick this part in README Status and rewrite README Handoff.
