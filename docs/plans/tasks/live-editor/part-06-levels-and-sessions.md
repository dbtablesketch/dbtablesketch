# Part 6: Levels and sessions

## Goal

Whoever loses access or their session hears it at once and loses nothing they made.

## Read first

1. This plan's README and part 5's Handoff.
2. RT-04.2 to RT-04.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. TM-03.5 and TM-03.7 beside it.
4. The files the Code section names.

## Known facts

- The server asks again every 30 seconds and with each batch, and `access` tells a new level. Nothing wakes the connections at once yet.
- The places that change a level: grants to people and groups, groups and their members, team members and roles, moving a diagram, its deletion; those that end a session: sign out, sign out everywhere, a password change or reset, suspending, deleting an account.
- `endedAccess` of the storage controller and `access-lowered.spec.ts` are what the editor does today after a refused save.
- The docs ask every 30 seconds with `If-None-Match` (DC-01.4).
- `develop` has `discussions-server` (#1202) now, with more places that judge a level: merge it in with your first push, not before the run of part 5's commit is read to its end.
- `single-sign-on` (#1223) works in `features/auth/`, `features/accounts/` and `features/teams/` at the same time and adds ways for a session to end and for a membership to change. Keep the port that tells the connections small, with one call in each of today's places after its transaction, and write into Handoff what its author has to call.
- `performance` missed PF-01.5 by 1 ms on `79241d03`. When it misses again on part 5's commit it is no flake: compare with `develop` (`907348a8`) and find what each change of the canvas costs now.
- Begin with the check runs of `da80d214`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/live/open_connections.rs`, `connection.rs`, `service.rs`, a small port the other features tell (`AccessChanges`), those features' services, `crates/dbtablesketch-server/tests/live_access.rs` (new); `apps/web/src/lib/features/live/`, `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` (`endedAccess`), `apps/web/src/lib/features/docs/`, `apps/web/tests/server/live-access.spec.ts`, `apps/web/tests/server/live-docs.spec.ts` (new).

1. **At once**: after its transaction each of those places tells the connections of a person, a diagram, a team or a session to look again; the look is today's check, so a place that is forgotten is late and never wrong. A test over the audit kinds or the route tables names the places.
2. **The editor** at view or comment: read-only with TM-03.5's message, back at edit without a reload; at 4404 the message for none or deleted. What was not sent stays with Save as a copy and Export.
3. **4401**: "You have been signed out." with Sign in in a new tab; after it the same account sends what waits, another one gets Reload and Save as a copy.
4. **The docs** of a signed-in person follow the connection, with view too, and keep their place; without a connection they ask as today.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-04.2, RT-04.3 (a grant, a group, a membership, a role) and RT-04.4 have Rust tests on both databases and Playwright tests for the messages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A connection whose person has no level any more is told nothing after that.
- Tick this part in README Status and rewrite README Handoff.
