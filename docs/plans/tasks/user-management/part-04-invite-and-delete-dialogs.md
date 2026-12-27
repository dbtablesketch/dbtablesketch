# Part 4: Inviting and deleting on the page

## Goal

Inviting and deleting are done on the page, and nobody loses a team by it.

## Read first

1. This plan's README and part 3's Handoff.
2. SV-10 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. TM-01.3 and TM-01.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `invite-form.svelte` and `invitation-link.svelte` (`features/teams/`) and `invite-guest-dialog.svelte` (`features/sharing/`) are the form and the link that is shown once.
- `/invite` tells its two kinds apart by `kind` (`OpenedInvitation` in `teams-client.ts`, `invitation-page.svelte`, `invitation-state.svelte.ts`).
- `delete-account-dialog.svelte` (`features/accounts/`) is the person's own deletion, with the email typed out.
- The audit log's page has one sentence for each kind of event, and a test that compares its list with the server's.

## Code

Files: `apps/web/src/lib/features/users/` (`invite-person-dialog.svelte`, `delete-user-dialog.svelte`, `pending-invitations.svelte`), `apps/web/src/lib/features/teams/invitation-page.svelte` and its state, `apps/web/src/lib/features/audit/describe-audit-event.ts`, the settings page of the instance, `apps/web/tests/server/users-invite.spec.ts`, `users-delete.spec.ts`, `CHANGELOG.md`.

1. **Invite a person**: email, then the link once with Copy; the pending ones below the list with Revoke.
2. **`/invite` for the instance**: "Mara invited you to DBTableSketch", Create account only, then the dashboard; signed in it says that this person has an account already.
3. **Delete account**: how many personal diagrams go, a choice of a new owner for each team that needs one, the email typed out. Delete is disabled until all is there. A 409 or 422 reads the teams again.
4. **`invitations_create_accounts`** is on `/settings/instance`; add it if it is not.
5. **The audit log's sentences** for the new kinds.
6. **The preview** has the dialogs and the page of the invitation; the changelog line; the size budget with its numbers in Decisions.

## Steps

1. `git pull` on `feat/user-management`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- SV-10.2 and SV-10.5 have Playwright tests on the server build, the first with sign-up and `invitations_create_accounts` off.
- Every check on the head commit passes, and `gh pr ready` ran.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of the dialogs in both themes and a narrow window.
- The dialog names no team that needs no new owner.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
