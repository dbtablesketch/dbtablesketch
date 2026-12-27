# Part 6: The reset pages

## Goal

A person who forgot their password gets back in without the admin.

## Read first

1. This plan's README and part 5's Handoff.
2. AC-05 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. SV-04.14 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `GET /api/instance/public` gives the signed-out pages what they need; it gets one more field, whether email is on.
- `features/accounts/account-page-frame.svelte` and `account-form-field.svelte` make `/login` and `/sign-up`; `features/auth/guards.rs` on the server lists the pages that open signed out.

## Code

Files: `apps/web/src/routes/forgot-password/`, `apps/web/src/routes/reset-password/`, `apps/web/src/routes/login/+page.svelte`, their preview pages, `apps/web/src/lib/i18n/en.ts`, the server's `features/instance/dto.rs` and `features/auth/guards.rs`, `apps/web/tests/server/password-reset.spec.ts`, `docs/plans/acceptance/07-platform.md` (SV-04.14's exceptions), `CHANGELOG.md`.

1. **`/forgot-password`** says the same after every address, and with email off the text of AC-05.1.
2. **`/reset-password`** reads the token from the fragment, takes it out of the address bar at once and sends it only in the body. A link that does not work offers to ask for a new one.
3. **Afterwards** `/login` opens with "Your password is changed. Sign in with it."
4. **The Playwright test** reads the mail from a fake SMTP server beside the server build.
5. **The description** of the pull request, with the two criteria that wait for later tasks.

## Steps

1. `git pull` on `feat/email-sending`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- AC-05.1 and AC-05.5 (but for the notice) have Playwright tests on the server build.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No page or request puts the token into a URL's path or query.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
