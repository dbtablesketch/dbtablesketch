# Part 5: What a guest can see

## Goal

A guest knows one diagram and nothing about whose it is.

## Read first

1. This plan's README and part 4's Handoff.
2. TM-05.6 and TM-06 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `GET /api/diagrams?shared=true` lists the diagrams a person is a guest on.
- Leaving a team is `DELETE .../members/me`; TM-06.4 has the same form for a diagram.
- A version's answer has its author's name.
- Decided by the adviser, record it in Decisions: a guest who leaves, and a guest whom an admin removes, also lose the diagram's unused invitations for their email, in the same transaction. Reason: the rule of D11, a kept link is no way back in; the admin can invite again. Removing a team member's direct grant deletes none, since they keep their team.
- `email-sending` is in the server too until its part 4 ends: look with `pgrep -x cargo` before each `cargo` command and wait for the other one, and add lines to shared files without moving any.
- Begin with the check runs of `4b17ebcb`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/access/grants/`, `crates/dbtablesketch-server/src/features/teams/groups/`, `route_rules.rs`, `crates/dbtablesketch-server/tests/guests.rs`, `user_groups.rs`.

1. **`DELETE /api/diagrams/{diagram_id}/access/me`** (row A1): 204 for a guest, 403 for anybody else who can open it, whose level stays.
2. **A test as a guest** calls every `GET` of the API and reads each body: no team name, no other person's email, no access list; 404 on the team and on every other diagram. A version's author is a name, which TM-06.3 allows; look for more than that.
3. **TM-06.6**: a guest who joins the team keeps the grant, and loses it on leaving.
4. **How many diagrams a group has access to**, for owners and admins, in the list of groups.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-06.3, TM-06.5 and TM-06.6 have Rust tests, and the server side of TM-06.4 and TM-05.6.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The guest's test takes the routes from the route tables, so a new route joins it by itself.
- Tick this part in README Status and rewrite README Handoff.
