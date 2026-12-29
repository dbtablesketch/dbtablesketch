# Part 3: Accounts, users and email

## Goal

An admin lets people in, helps them and removes them, without the command line.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/archive/user-docs/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. `CHANGELOG.md`, `[Unreleased]` against the last beta: `git diff v0.1.0-beta.2 -- CHANGELOG.md`.
4. `crates/dbtablesketch-server/config.example.toml`, the mail settings.
5. The files the Code section names.

## Known facts

- Settings has Account, Notifications, Teams, Users, Instance and Audit log, some for the admin alone or with email alone: look at `apps/web/src/lib/features/` and the routes below `/settings`.
- `reset-password` on the command line still works and is the way without email.
- There can be several admins now (Make admin), so "the admin's account cannot be deleted" has to be checked.
- For part 3, from the adviser: `discussions.md` gets its link to `email.md` in this part, once that page exists. The mails about discussions are two kinds with a switch each under Settings > Notifications (`notification-messages.ts`).
- Begin with the check runs of `187e1a78`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `docs/wiki/self-hosting/accounts-and-settings.md`, `users.md`, `email.md` (new), `docs/wiki/self-hosting/meta.json`, `configuration.md`, `docker.md` where it says the same.

1. **`accounts-and-settings.md`**: letting people in (invitations, Accounts by invitation, public sign-up), one's own account, a confirmed address, notifications, the dashboard with its places, the table of instance settings.
2. **`users.md`**: the list, inviting, Suspend, Make admin, deleting an account and what becomes of its diagrams.
3. **`email.md`**: setting it up in the app or by the environment, the test mail, which mails go out and to whom, what they never hold, the secret key.
4. **`configuration.md`**: links to these pages; "If you change the code" says Star on GitHub, as the app does.

## Steps

1. `git pull` on `docs/docs-for-beta-3`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The table of instance settings has every one the page shows, compared by hand with the code.
- `configuration-page.test.ts` passes in CI.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No sentence says that the server sends no emails.
- Tick this part in README Status and rewrite README Handoff.
