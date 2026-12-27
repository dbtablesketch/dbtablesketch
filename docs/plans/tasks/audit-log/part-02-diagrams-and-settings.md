# Part 2: Events of diagrams and of the instance

## Goal

Who opened a diagram to whom, and who changed the instance, can be read afterwards.

## Read first

1. This plan's README and part 1's Handoff.
2. D25 in `docs/plans/04-decisions.md`, The audit log, and the three rights matrices of D24.
3. SV-12 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- Writes of A4 start with `begin_checked_write(level_check, diagram_id)`: grants in `sqlite/grants.rs`, visibility and the share link in `SharingRepository` (`make_public`, `make_private`, `replace_share_id`), deleting a diagram in `DiagramRepository::delete`, another person's version in `VersionRepository::delete`, invitations to a diagram in `sqlite/invitations.rs`.
- Deleting one's own version is row A3 and writes no event. A personal diagram writes none at all (`team_id` of the diagram is null).
- The instance's writes have no table: `PUT /instance/settings`, `PUT /instance/email`, `POST /instance/email/test`, `POST /instance/update-check` (`features/instance/`, `email/`, `update_check/routes.rs`). `InstanceSettingsRepository::save` stores all given values in one transaction, for the email settings too.
- `INSTANCE_SETTINGS` (`features/instance/settings.rs`) is the registry of the settings; the email settings are in `features/email/settings.rs`, the password encrypted.
- `ClientAddress` (`features/auth/client_address.rs`) is an extractor by SV-04.12's rule.
- `bun run check` failed in part 1 only because the WebAssembly modules are not built in this worktree. This part changes nothing in `apps/web/`, so format, lint, `cargo clippy` and `cargo fmt --check` are enough here; CI builds the modules.
- `live-server` part 3 runs `cargo` in its own worktree at the same time: look with `pgrep -x cargo` first.
- Begin with the check runs of `dd988e08`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/audit/`, both adapters' `grants.rs`, `invitations.rs` and the sharing, versions, diagrams and settings parts of `sqlite.rs` and `postgres.rs`, `features/instance/route_rules.rs` (new), `features/instance/`, `features/email/`, `features/update_check/`, `crates/dbtablesketch-server/tests/audit_events_of_diagrams.rs`, `audit_events_of_settings.rs`, `audit_secrets.rs`.

1. **A4 on a team's diagram**: a grant given, changed or removed (whose, the old and the new level), an invitation made or revoked, a guest joined, left or removed, public or private, a new share link (without the share id), another person's version deleted, the diagram deleted. The subject is the diagram, by its id.
2. **`INSTANCE_ROUTE_RULES`** for every path below `/instance` that only the admin may use, built with `RuledRouter`, with the kinds of each line and a test as for the other two tables: a route below `/instance` in no table fails. `user-management` adds its own lines. The test mail and the update check change nothing in the settings: decide whether they are events, and record it.
3. **Settings**: one event for each setting whose value really changed, with the old and new value; for the email settings the rule of D4, and a password says only that it changed. The registry says which settings may show their value, and the default is that they may not.
4. **The client address** goes into every instance event.
5. **SV-12.3**: one test sends all requests of the three tables with passwords, tokens, emails, names and a document that it can recognize, then reads the whole `audit_events` and finds none of them. Keep the list of requests in `tests/common/`, since part 3 adds the accounts'.

## Steps

1. `git pull` on `feat/audit-log`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The tests of part 1 cover the diagrams' and the instance's table too, on both databases.
- SV-12.3 has its Rust test.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A `PUT` of a diagram's document writes no event.
- The answers of all these requests are as before.
- Tick this part in README Status and rewrite README Handoff.
