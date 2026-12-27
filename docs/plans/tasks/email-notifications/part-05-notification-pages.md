# Part 5: The pages

## Goal

A person manages their mails in one place, or from the mail itself.

## Read first

1. This plan's README and part 4's Handoff.
2. AC-06 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `features/accounts/reset-password-*` is the pattern of a page that opens from a mail: it takes the token out of the address bar and out of the history entry.
- `/invite` keeps its token over signing in; `/confirm-email` needs the same.
- The server lists the pages that open signed out in `page_redirect` (`routes.rs`), and SV-04.14 names them.
- The settings navigation is in `apps/web/src/routes/settings/+layout.svelte`.
- The adviser reads part 4's code while you work and sends what it finds into this tab.
- This is the last part: it waits until every check on the head commit has passed before `gh pr ready`. `live-code` (#1174) may be merged before it: when `develop` moves, merge it in and look at the migration numbers again.
- The size of all JavaScript is measured in the `js` job: keep the three pages small, and share what the reset and invitation pages have.
- Begin with the check runs of `9b792211`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/routes/confirm-email/`, `apps/web/src/routes/unsubscribe/`, `apps/web/src/routes/settings/notifications/`, `apps/web/src/routes/settings/account/`, `apps/web/src/lib/features/notifications/` (new), `apps/web/src/lib/server-api/`, `apps/web/src/lib/i18n/notification-messages.ts`, their previews, `crates/dbtablesketch-server/src/routes.rs`, `apps/web/tests/server/notifications.spec.ts`, `apps/web/tests/server/confirm-email.spec.ts`, `docs/plans/acceptance/07-platform.md` (SV-04.14's exceptions), `CHANGELOG.md`.

1. **The previews first**: the settings page, the account's address in each state, both pages from a mail.
2. **`/settings/account`** says whether the address is confirmed, with Send confirmation.
3. **`/confirm-email`** signed in, signed out, and as somebody else.
4. **`/settings/notifications`** with a switch for each kind, and a note with Send confirmation while the address is not confirmed, since nothing is sent then.
5. **`/unsubscribe`** changes nothing until its button is pressed, names the kind, and works signed out.
6. **With email off** none of it shows.
7. **The changelog**, the size budget with its numbers, and the pull request's description.

## Steps

1. `git pull` on `feat/email-notifications`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- AC-06.1, AC-06.5 and AC-06.6 have Playwright tests that read the mail from the fake mail server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of each preview state in both themes and at a width of 360.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
