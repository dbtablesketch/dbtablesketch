# Part 7: Invitations

## Goal

An invitation works once, for the invited email, and tells nobody else anything.

## Read first

1. This plan's README and part 6's Handoff.
2. TM-01 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D24 in `docs/plans/04-decisions.md` (Invitations are links, Sign-up through an invitation).
4. The files the Code section names.

## Known facts

- Sessions already store only a token's SHA-256 hash; `share_id.rs` makes random ids; `sign_in_limit.rs` counts attempts.
- Instance settings are a registry (`instance/settings.rs`).

## Code

Files: `crates/dbtablesketch-server/src/features/invitations/` (new), `auth/sign_up_service.rs`, `instance/settings.rs`, `crates/dbtablesketch-server/tests/invitations.rs`.

1. **Invite, list and revoke**; inviting the same email again replaces. The answer is the same whether or not the email has an account or is in the team already (decide the second and record it).
2. **Read by token** (in the body of a `POST`, never in a path or query, so no log holds it), **accept**, and **sign up with it**.
3. **One 404** for used, expired, replaced, revoked, unknown, and an inviter who could not invite any more.
4. **Accepting at once**: the row is deleted in the statement that decides, so one of two wins.
5. **`invitations_create_accounts`** in the registry, on by default; the settings page gets its switch.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-01.2 and TM-01.4 to TM-01.6 have Rust tests, with a fake clock and a race.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `tests/secrets.rs` covers the token: it is in no log line.
- Tick this part in README Status and rewrite README Handoff.
