# Part 3: Wherever the name is

## Goal

Every place that shows a person can show their photo.

## Read first

1. This plan's README and part 2's Handoff.
2. AC-07 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. RT-02.6 in `docs/plans/acceptance/05-sharing-teams.md`.
4. Part 2's Handoff.
5. The files the Code section names.

## Known facts

- Names are told in: the session's answer, `joined` and `presence` of the live connection, discussions and their events, proposals, a team's members and invitations, Manage access, the Users page. `git grep -n "is_guest\|user_name\|author" -- crates/dbtablesketch-server/src` finds more.
- RT-02.6 says that names and levels are all that is sent about people: the avatar's id is the third, so the criterion is reworded, and its Rust test reads every message. `docs/plans/09-core-interface.md` describes them.
- A changed name reaches a live diagram already (`set_person` in `features/live/present_people.rs`): the photo goes the same way.
- A program's proposal has a token's name and no photo.
- `/v1`, MCP, the shared view, embeds and mails read some of the same rows: the test of AC-07.8 reads each of their answers for the id.
- Work locally: nothing is pushed (README, Local only for now). One `cargo` command at a time, `cargo clean` at the end: another session works beside this one on a laptop of 8 GB.
- Proposals: the panel (`feat/proposals-panel`) is written and not merged, so on this branch only the server half is there. Put `avatar_id` beside the sender and the decider in the server answers here, and note in Handoff which app files of that branch have to read it (`git show feat/proposals-panel:<path>` shows them), for part 4 or the merge.
- No test of parts 1 and 2 has run.

## Code

Files: the `dto.rs` of the features above, `crates/dbtablesketch-server/src/features/live/`, `packages/core-protocol/src/live.ts`, `apps/web/src/lib/server-api/`, `crates/dbtablesketch-server/tests/avatars_beside_names.rs`, `avatars_not_in_public.rs` (new), `docs/plans/09-core-interface.md`.

1. **`avatar_id`** in each answer and message, from one join in each query and no request more.
2. **The clients** of the app read it, null when it is missing.
3. **Live**: a new or removed photo is told within 5 seconds.

## Steps

1. `git pull` on `feat/profile-photo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The server's half of AC-07.6 and AC-07.8 has Rust tests that name them.
- The number of queries for a page of 100 discussions or members is what it was.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The OpenAPI document and `mcp-tools.json` are unchanged.
- Tick this part in README Status and rewrite README Handoff.
