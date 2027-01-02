# Part 2: Invitations on the page

## Goal

A person who invites knows whether a mail is on its way or whether they have to send the link.

## Read first

1. This plan's README and part 1's Handoff.
2. TM-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Three places invite: `features/teams/invite-form.svelte` with `invitation-link.svelte`, `features/sharing/invite-guest-dialog.svelte`, `features/users/invite-person-dialog.svelte`. Their lists are in the team's page, `guest-access-list.svelte` and `pending-invitations.svelte`.
- `email_on` is in `GET /api/instance/public`.
- `apps/web/tests/server/fake-mail-server.ts` receives mails beside the server build; `settings-email.spec.ts` turns email on.
- Each place has its design preview, with fixed data.
- The code of part 1 is on `c9358284`; the commit after it only adds a line to part 4's file, and its run took the place of the one before.
- Begin with the check runs of `65b541b4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/teams/`, `apps/web/src/lib/features/sharing/`, `apps/web/src/lib/features/users/`, `apps/web/src/lib/server-api/` (`teams-client.ts`, `access-client.ts`, `users-client.ts`), `apps/web/src/lib/i18n/`, the previews, `apps/web/tests/server/invitation-mails.spec.ts`.

1. **After inviting**: "We are sending it to <address>." beside Copy link, or that no mail went out and the link has to be sent by hand.
2. **The lists** show Sent, Waiting or Not sent, one component for the three, and nothing for an invitation made before there was a status.
3. **Send again** in the row's menu, by keyboard too; it says that the old link stops working, and gives the new one to copy.
4. **With email off** nothing speaks of email, also not in the lists.

## Steps

1. `git pull` on `feat/email-notifications`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-09.2 and TM-09.4 have Playwright tests on the server build, one without SMTP; axe finds nothing in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of the three places in both themes and at a width of 360.
- Tick this part in README Status and rewrite README Handoff.
