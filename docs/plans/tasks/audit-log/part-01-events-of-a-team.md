# Part 1: The event, and those of a team

## Goal

Every change of a team leaves one event, and neither can exist without the other.

## Read first

1. This plan's README.
2. D25 in `docs/plans/04-decisions.md`, The audit log, and the three rights matrices of D24.
3. SV-12 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. `docs/plans/06-data-model.md`, the row `audit_events` (`grep -n`).
5. The files the Code section names.

## Known facts

- Writes on a team start with `begin_checked_team_write` or `begin_member_change` (`src/infrastructure/db/sqlite/teams.rs`, `postgres/teams.rs`), which judge the role inside the transaction; the old role is among the rows `begin_member_change` reads. Groups are in `sqlite/groups.rs` with `begin_group_write`, invitations in `sqlite/invitations.rs`. Shared statements are in `team_sql.rs`, `group_sql.rs`, `invitation_sql.rs`.
- The tables of routes are `TEAM_ROUTE_RULES` (`features/teams/route_rules.rs`) and `ROUTE_RULES` (`features/access/route_rules.rs`), lines of `RuledRoute` (`features/access/ruled_router.rs`). A route whose row depends on whom the request names has a line for each row.
- `tests/team_route_roles.rs` has an example request for each line of the team's table, which fits a test over all of them; `tests/common/team_server.rs` has the server with a team.
- Ids are `uuid_v7_at(now)` (`features/auth/clock.rs`); the repositories do not know the time, so it comes in as a value.
- `ON DELETE CASCADE` takes a team's rows with it. `account_deletion.rs` of both adapters ends memberships and deletes teams whose only member the person was.

## Code

Files: `crates/dbtablesketch-server/migrations/sqlite/0015_audit_events.sql` and `postgres/`, `crates/dbtablesketch-server/src/features/audit/` (new: `mod.rs`, `event.rs`, `kind.rs`), `crates/dbtablesketch-server/src/infrastructure/db/audit_sql.rs`, both adapters' `teams.rs`, `groups.rs`, `invitations.rs`, `features/teams/`, `features/invitations/`, `features/access/ruled_router.rs`, `crates/dbtablesketch-server/tests/audit_events_of_teams.rs`.

1. **The table** `audit_events`: `id`, `at`, `actor_user_id` (null for the operator), `kind`, `subject_type`, `subject_id`, `details` (JSON text), `team_id` (null for an instance event), `client_address` (null for a team's). Indexes for the newest first of one team, of the instance, and for deleting by age.
2. **`AuditKind`**: an enum with a stable text for each kind, such as `team_renamed`, `member_role_changed`, `member_removed`, `member_joined`, `member_left`, `group_created`, `group_changed`, `group_deleted`, `group_member_added`, `group_member_removed`, `invitation_created`, `invitation_revoked`, `team_deleted`. One table says for each kind whether it is a team's or the instance's.
3. **`AuditDetails`**: a closed type, not free JSON: old and new role, level, name of a team or group, setting, the way of signing in, or "changed". What may not be stored has no way in.
4. **`AuditSource`** given to each write by its service: the event's id, the time and the person. The adapter fills in what only the transaction knows (the old value, whether anything changed) and inserts through one function for each database.
5. **The route table**: each line says which kinds its request writes, or that it writes none, and a test fails for a `POST`, `PUT`, `PATCH` or `DELETE` line of B5 and B6 that says none. Make it a field that must be filled in, so a new line cannot forget it; give `ROUTE_RULES` the field too, with A4's kinds named already (part 2 writes them).
6. **Every write of B5 and B6**, and joining, leaving and the end of a membership by account deletion (D6).

## Steps

1. `git pull` on `feat/audit-log`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A Rust test on both databases sends every line of `TEAM_ROUTE_RULES` allowed and refused, and compares the events with the table: one for each allowed change, none for a refused or a reading one, and none for a change to the value it has already.
- A Rust test for SV-12.4 makes the insert fail (the table renamed inside the test) and finds the database as it was after each of these requests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Changing a role and removing a member cost at most one statement more than before.
- `grep -rn` finds no name or email of a person going into an event.
- Tick this part in README Status and rewrite README Handoff.
