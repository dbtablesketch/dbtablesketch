# Part 4: Single sign-on, the audit log and the proxy

## Goal

An admin connects a provider and sees who changed what.

## Read first

1. This plan's README and part 3's Handoff.
2. `docs/plans/archive/user-docs/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. `CHANGELOG.md`, `[Unreleased]` against the last beta: `git diff v0.1.0-beta.2 -- CHANGELOG.md`.
4. The Handoff of `docs/plans/archive/single-sign-on/README.md` and `audit-log/README.md`.
5. The files the Code section names.

## Known facts

- CI signs in at a real Keycloak (`grep -n Keycloak .github/workflows/ci.yml`), so its steps can be written; steps for another provider only as far as the standard goes.
- Live editing needs WebSocket: `https-and-proxy.md` has examples of proxies, some of which need two more lines for it. The app says once when live editing is not available.
- Upgrading several servers on one database: only what a test shows.
- The adviser read parts 2 and 3 and found nothing to change in them; follow the list "For part 4" in Handoff.
- The two wordings of the app that Handoff names (`adminCannotDeleteAccount` in `en.ts`, `unavailable` in `live-messages.ts`) are mended in part 5, not here. Keep both in Handoff.
- `patch-contract-and-prompts` (#1285) merges soon and adds `/agents.md`, Tools > AI prompts and the page of the patch format. They belong to 0.5.0, but are in the beta when it is made after that merge: part 5 decides with develop as it is then.
- Begin with the check runs of `99ce77a1`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `docs/wiki/self-hosting/single-sign-on.md`, `audit-log.md` (new), `meta.json`, `https-and-proxy.md`, `database.md` and `backup-and-upgrade.md` where they need it.

1. **`single-sign-on.md`**: the address to register, issuer, client id and secret, who gets an account, a required claim, teams from groups, turning password sign-in off and the way back in, connecting an existing account, how long a sign-in lasts.
2. **`audit-log.md`**: the server's and a team's, what is in them, filters, export, how long they are kept, what is never in them.
3. **`https-and-proxy.md`**: WebSocket in each example, how to see that it works; the settings of the frame for private embeds when a proxy sets headers.

## Steps

1. `git pull` on `docs/docs-for-beta-3`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every variable of `DBTABLESKETCH_SSO_*` is explained once, on this page or in the table.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No secret in an example looks like a real one.
- Tick this part in README Status and rewrite README Handoff.
