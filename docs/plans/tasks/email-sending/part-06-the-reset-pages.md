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
- The check runs of `3179666d` are complete: 62 of 62 passed, the Windows job among them. So part 4's fix for Windows is confirmed, and every test of parts 1 to 5 has run and passed. What Handoff says about open checks is settled.
- This is the last part: wait for every check on the head commit, fix what fails, then write the description of the pull request and run `gh pr ready 1137`. The description never says "Closes" for a feature issue. The two criteria that wait: AC-05.3 (accounts without a password come with `single-sign-on`) and AC-05.5's notice (`email-notifications`).
- `people-and-guests` runs beside this task and has not merged. Bring `develop` in before the last push only if it moved.
- The new pages must not load anything from another host, and `/reset-password` must send no referrer with the token; the fragment is removed from the address bar with `replaceState` before the first request. Test that the token is in no request's address.
- `/forgot-password` and `/reset-password` must open for somebody who is signed in too, or send them on in a way that does not lose a valid link; decide it, test it and record it in Decisions.
- `totalGzipBytes` has about 6,700 bytes left. If the pages need more, raise it with the numbers in Decisions; the first load of the static build must not grow.
- Begin with the check runs of `3179666d`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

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
