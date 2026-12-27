# Part 3: The Users page

## Goal

An admin finds an account among hundreds and changes it without a mistake.

## Read first

1. This plan's README and part 2's Handoff.
2. SV-10 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. `docs/plans/archive/audit-log/README.md`, Decisions and Handoff of its last part (`grep -n`).
4. The files the Code section names.

## Known facts

- `settings/+layout.svelte` has the navigation with the entries only an admin sees; `/settings/audit` is the newest page of this kind, with its start page, state class, preview states and tests.
- The dashboard draws only the cards in view (`features/dashboard/`, tested in `dashboard-many-diagrams.spec.ts`): the pattern for fewer than 60 rows in the DOM.
- The server tests are in `apps/web/tests/server/`, with steps in `account-steps.ts` and `team-steps.ts`.
- From part 1: `/settings/account` hides Delete account from every admin, by AC-02.5's old rule. Show it to an admin while the server allows it, and AC-02.5's sentence only to the last one (SV-10.4), with the test of AC-02.5 for both.
- `live-server` (#1154) will be on `develop` soon. It has migration 0014, the connection `GET /api/diagrams/{diagram_id}/live` and `PUT` through `LiveService`. When it is merged, merge `develop` in with a merge message and keep both sides in `state.rs`, `route_rules.rs` and the adapters; suspending or deleting an account ends its live connections with the check every 30 seconds, at once comes with `live-editor`.
- Begin with the check runs of `c350adc8`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/users/` (new: `users-page.svelte`, `user-row.svelte`, `user-dialogs.svelte`, `users-state.svelte.ts`, `load-users-page.ts`, tests), `apps/web/src/lib/server-api/users-client.ts`, `apps/web/src/lib/i18n/users-messages.ts`, `apps/web/src/lib/features/design-preview/preview-users.svelte`, `apps/web/src/routes/settings/users/`, `design-preview/users/[[state]]/`, `apps/web/tests/server/users-page.spec.ts`, `apps/web/tests/e2e/users-preview.spec.ts`.

1. **The preview first**: a few accounts, 500, a search without a result, a failed load, each dialog, a narrow window.
2. **The list**: name, email, Admin and Suspended as badges, created and last sign-in; the next 50 come while scrolling, and rows out of view leave the DOM without losing the keyboard's place. Screen readers get the number of accounts loaded.
3. **The menu of a row**: Suspend, Unsuspend, Make admin, Remove as admin, each behind a question that says what happens; what the last admin's rule forbids is disabled with its reason. Delete account is part 4.
4. **One's own row**: after removing oneself as admin the page goes to `/settings/account`.
5. **`/login`** says "This account is suspended. Ask the admin of this instance." for `account_suspended`.
6. **Refusals** (409 `last_admin`, 404 for an account deleted meanwhile) read the list again and say what happened.

## Steps

1. `git pull` on `feat/user-management`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SV-10.6 has its Playwright tests on the server build with 500 accounts: keyboard only, fewer than 60 rows, axe in both themes, and another user sent to `/settings/account`.
- SV-10.3 has a Playwright test in two browsers: the suspended person's next request leads to `/login`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of the page in both themes and a narrow window.
- Tick this part in README Status and rewrite README Handoff.
