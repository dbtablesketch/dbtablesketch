# Part 2: Kept on the server

## Goal

The server keeps one small picture for an account and gives it to people who are signed in.

## Read first

1. This plan's README and part 1's Handoff.
2. AC-07 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D40 in `docs/plans/04-decisions.md`.
4. Part 1's Handoff.
5. The files the Code section names.

## Known facts

- The share image is the pattern: `crates/dbtablesketch-server/src/features/sharing/routes.rs` (a body limit of its own), `service.rs` (415, never decoded), migration `0010_diagram_share_images.sql` in both dialects. The next number of a migration is the next free one on `develop`: another branch may take it first.
- A JPEG's size stands in its SOF marker: a small reader walks the markers up to it. It takes baseline and progressive, and refuses anything cut short without reading past the end.
- The account's routes are in `features/accounts/`; what an account deletion takes along is in `infrastructure/db/account_deletion_sql.rs`, where the foreign key does it by itself.
- A new route needs its line in the rules of access and in the lists that tests hold (`PUBLIC_ROUTES` must not have it), and the tests with both databases.
- An admin's action on the Users page and its audit event: `features/users/`, and a new `AuditKind` is sorted into `can_change_access` in `tests/live_access.rs`.
- Upgrades from every published release run in CI (DR-08.1) and need nothing more.
- Work locally: nothing is pushed (README, Local only for now). `cargo check`, `cargo clippy` without `--all-targets` and `cargo fmt --check`, one at a time, then `cargo clean`: another session may be at work on this laptop of 8 GB.
- `feat/proposals-panel` and `feat/docs-in-the-palette` are not merged and have no migration of their own: the next free number is the one after the newest file here.
- No test of part 1 has run. The first CI run has to be read for the turned picture (`imageOrientation` with `resizeWidth`), and `small-photo.ts` decodes again when that one is wrong.

## Code

Files: `crates/dbtablesketch-server/src/features/avatars/` (new: `mod.rs`, `routes.rs`, `handlers.rs`, `service.rs`, `repository.rs`, `jpeg_size.rs`), the adapters in `crates/dbtablesketch-server/src/infrastructure/db/`, a migration for SQLite and one for PostgreSQL, `crates/dbtablesketch-server/src/features/users/`, `crates/dbtablesketch-server/tests/avatars.rs` (new), `docs/plans/06-data-model.md`, `docs/plans/11-ui-architecture.md` (Routes).

1. **The table** `user_avatars`: the account, a random id of its own, the bytes.
2. **`PUT` and `DELETE /api/account/avatar`** and **`GET /api/avatars/{avatar_id}`** as the criteria say.
3. **`jpeg_size(bytes)`** with tests of cut, wrong and hostile files.
4. **`DELETE /api/users/{user_id}/avatar`** for an admin, with the audit event.

## Steps

1. `git pull` on `feat/profile-photo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AC-07.4, AC-07.5 and AC-07.7 have Rust tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No new crate. The image's size grew by the code alone; the number is in Handoff.
- Tick this part in README Status and rewrite README Handoff.
