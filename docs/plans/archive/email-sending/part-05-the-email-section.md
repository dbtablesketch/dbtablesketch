# Part 5: The Email section

## Goal

An admin sets up email, tests it and sees what the environment has set.

## Read first

1. This plan's README and part 4's Handoff.
2. SV-11 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `apps/web/src/routes/settings/instance/+page.svelte` shows field errors under a refused setting; `features/settings/updates-section.svelte` is a section with its own client; `apps/web/tests/server/settings-updates.spec.ts` is its test.
- `people-and-guests` runs beside this part, in the server now and in the browser from its part 6: new texts of this task go into a file of their own beside `i18n/en.ts` (that task has `people-messages.ts`), not into `en.ts`, and `performance-budgets.json` changes only when the `js` job says it must.
- Begin with the check runs of `f2a6c165`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/settings/email-section.svelte`, `apps/web/src/lib/server-api/email-settings-client.ts`, the settings page, a page under `apps/web/src/routes/design-preview/`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/server/settings-email.spec.ts`.

1. **The section** renders props only, so the preview shows every state with fixed data: off, on, set by the environment, password to be entered again, the test's success and its failure at each step.
2. **The password** is never filled in; "A password is saved" stands beside an empty field. Changing host, port or security asks for it again before Save.
3. **Without a public URL** the switch is disabled and the text names `DBTABLESKETCH_PUBLIC_URL`.
4. **Send a test email** uses the saved settings, so it is disabled while there are unsaved changes.

## Steps

1. `git pull` on `feat/email-sending`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A Playwright test on the server build saves, tests and turns off email; the section passes the axe check in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `totalGzipBytes` (910,000, with 905,462 used on 2026-12-27) was raised only by what was needed, with the numbers in Handoff.
- Tick this part in README Status and rewrite README Handoff.
