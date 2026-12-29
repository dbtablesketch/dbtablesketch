# Part 1: Teams, access and folders

## Goal

Somebody who runs a team finds out who can do what, and changes it.

## Read first

1. This plan's README.
2. `docs/plans/archive/user-docs/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. `CHANGELOG.md`, `[Unreleased]` against the last beta: `git diff v0.1.0-beta.2 -- CHANGELOG.md`.
4. The rights matrix in D24 of `docs/plans/04-decisions.md`, to check the table of levels.
5. The files the Code section names.

## Known facts

- Team roles are owner, admin and member; a diagram's levels are view, comment, edit and manage access (`crates/dbtablesketch-server/src/features/teams/route_rules.rs` and `features/access/route_rules.rs` say what each may do).
- A group has a default level, which only diagrams made in the team or moved into it from then on get.
- `sharing/embeds.md` says that only public diagrams can be embedded; private ones can by now.

## Code

Files: `docs/wiki/working-together/meta.json`, `teams.md`, `access.md` (new), `docs/wiki/meta.json`, `docs/wiki/sharing/embeds.md`, `docs/wiki/sharing/public-link.md`.

1. **`teams.md`**: making a team, inviting with a link that works once, roles, leaving and removing, groups with their default level, deleting a team, what becomes of its diagrams.
2. **`access.md`**: the table of levels; Manage access with people and groups; guests on one diagram; what happens to the changes of somebody who loses access; folders; Move to, and who loses access by it.
3. **`embeds.md`**: private diagrams, who sees them, what the page around them needs.
4. **`public-link.md`** where a team's diagram differs.

## Steps

1. `git pull` on `docs/docs-for-beta-3`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every action on both pages names who may do it, and Handoff names the test or file that shows it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No page still says that each person sees only their own diagrams.
- Tick this part in README Status and rewrite README Handoff.
