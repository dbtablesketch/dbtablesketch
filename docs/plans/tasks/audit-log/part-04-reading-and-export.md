# Part 4: Reading, keeping and exporting

## Goal

The right people read the log, for as long as the admin wants, and can take it away as a file.

## Read first

1. This plan's README and part 3's Handoff.
2. D25 in `docs/plans/04-decisions.md`, The audit log, and the three rights matrices of D24.
3. SV-12 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. TM-03.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- A new route below a team needs its line in `TEAM_ROUTE_RULES` (row B5) and its request in `tests/team_route_roles.rs`; one below `/instance` its line in part 2's table. The guests' test keeps a list of the API's other `GET`s, and `tests/guards.rs` one of what needs a session.
- `features/update_check/daily_check.rs` is a task with a beat of an hour on the port `Timer`, which tests move by hand; `lib.rs` starts and aborts it.
- A setting is one entry in `INSTANCE_SETTINGS`; the field errors come from its `check`.
- SQLite's readers are a pool of their own beside the one writer: an open read transaction holds back the write-ahead log's clean-up.
- `live-server` part 5 runs `cargo` in its own worktree at the same time: look with `pgrep -x cargo` first. In its migration 0014 the document of a diagram moves out of `diagrams` into `diagram_documents`: read nothing of `diagrams` here but its id, name and team.
- The filter by person looks at two columns (who did it, whom it was about) and some events name a person only in `details.user_id`: decide which of them count, record it, and measure that filter with 100,000 events too.
- Begin with the check runs of `8389ccfb`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/audit/` (`repository.rs`, `service.rs`, `handlers.rs`, `routes.rs`, `dto.rs`, `cursor.rs`, `filter.rs`, `export.rs`, `daily_clean_up.rs`), `audit_sql.rs`, both adapters, `features/instance/settings.rs`, `state.rs`, `routes.rs`, `lib.rs` (a line or two each), `crates/dbtablesketch-server/tests/audit_reading.rs`, `audit_export.rs`, `audit_clean_up.rs`, `docs/plans/06-data-model.md`.

1. **`GET /api/instance/audit`** and **`GET /api/teams/{team_id}/audit`**: newest first, 50 at a time, `next_cursor` over time and id, so an event written meanwhile neither repeats nor hides another. Filters: `person_id` (who did it or whom it was about), `kind`, `from` and `to` as moments. A value that cannot be read answers 422 with the field.
2. **An event in the answer**: `id`, `at`, `kind`, `person`, `subject` with its type, id and the name it has now, `details`, and for the instance `client_address`. A person or thing that is gone has no name and `is_deleted`; the page says it in words. All names of a page are read in a fixed number of queries.
3. **People to filter by**: a small search over the people the log names, 20 at most, for the same readers.
4. **Rights**: 403 `forbidden` to a user who is no instance admin; for a team as row B5 with the 404 of an unknown team, for the instance admin too.
5. **`audit_days`** in the settings: 365, from 30 to 3650, else 422. Once a day a task deletes older events, a few thousand at a time, the teams' too; it writes no event.
6. **`GET .../audit/export?format=csv` or `json`** with the same filters, as a file with a name that has the date: read in pages by cursor up to the moment it began, never as one open read, and sent as a stream. Its own event is stored before the first byte. In CSV a cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a `'` in front, and quotes, commas and line breaks are escaped as RFC 4180 says.

## Steps

1. `git pull` on `feat/audit-log`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SV-12.5 has its Rust test with the five kinds of person, SV-12.6 one with a fake clock on both databases, SV-12.8 one with 10,000 events that shows that the file comes in pieces.
- A test over the route tables finds no route that changes or deletes an event (SV-12.4).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The time of one page of 50 with 100,000 events, measured in CI by a step that is taken out again, stands in Handoff for both databases.
- The CSV of an event with a team named `=1+1` is safe.
- Tick this part in README Status and rewrite README Handoff.
