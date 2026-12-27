# Part 5: The pages

## Goal

An admin finds out in a minute who changed what.

## Read first

1. This plan's README and part 4's Handoff.
2. SV-12 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. `docs/plans/archive/people-and-guests/README.md` or `docs/plans/tasks/people-and-guests/README.md`, Decisions D20 and D21 and the groups page in Handoff (`grep -n`).
4. The files the Code section names.

## Known facts

- `settings/+layout.svelte` has the navigation: `SettingsSection` and `sections`, Instance only for an admin. The team's page links to its groups page (`team-settings.svelte`); the pattern of a page below a team is `team-groups-start-page.svelte`, `load-team-pages.ts` and `routes/settings/teams/[teamId]/groups/`.
- The preview's pages are `/design-preview/teams/<state>` and `/design-preview/email/<state>`; they give the state classes their requests as functions, so preview and app run the same code.
- The server tests are in `apps/web/tests/server/`, one small file for each feature, with steps in `team-steps.ts` and `account-steps.ts`.
- All JavaScript is 942,851 of 950,000 bytes gzip (D20 of `people-and-guests`), so this page needs a higher budget.
- The WebAssembly modules are in this worktree now (`apps/web/src/lib/core/wasm-modules/`, not in git), so `bun run check` runs whole; run it.
- This is the last part. The gap that migration 0015 leaves on `develop` until `live-server` brings 0014 is meant to be there: both are applied whichever comes first.
- Give the two pages one sentence for each of `AuditKind::ALL`; a test compares the page's list with the server's, so a later kind cannot be forgotten.
- Begin with the check runs of `7fb983c8`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/audit/` (new: `audit-log.svelte`, `audit-filters.svelte`, `describe-audit-event.ts`, `audit-log-state.svelte.ts`, `load-audit-pages.ts`, tests), `apps/web/src/lib/server-api/audit-client.ts`, `apps/web/src/lib/i18n/audit-messages.ts`, `apps/web/src/lib/features/design-preview/preview-audit.svelte`, `apps/web/src/routes/settings/audit/`, `settings/teams/[teamId]/audit/`, `design-preview/audit/[[state]]/`, `settings/instance/+page.svelte` (`audit_days`), `apps/web/tests/server/audit-log.spec.ts`, `apps/web/tests/e2e/audit-log-preview.spec.ts`, `CHANGELOG.md`.

1. **The preview first**: the instance's log, a team's, one without events, one that a filter empties, a failed load, a narrow window. It has every kind of event.
2. **One sentence for each kind** in `describe-audit-event.ts`, a table and not a growing `match`: "Mara changed Ben's role from member to admin". Deleted account, Deleted diagram and Deleted team where a name is gone. A kind the page does not know shows its text and breaks nothing. A unit test goes through all kinds of the server.
3. **The list**: time (the exact one in a tooltip), sentence, client address for the instance; Show more loads the next 50 and keeps the focus and the place. Filters by person, kind and dates are in the address, so a reload keeps them; days are those of the reader's time zone.
4. **Export** as CSV or JSON with the filters set, as a plain link that downloads.
5. **Where it is found**: Audit log in the settings navigation for the instance admin, and a link on the team's page for its owners and admins. Anybody else who opens the pages is treated as by the pages beside them.
6. **Keep log for days** on `/settings/instance`, with its field error.
7. **The changelog line**, and the size budget with its numbers in Decisions.
8. Look at the pictures of both pages in both themes and a narrow window.

## Steps

1. `git pull` on `feat/audit-log`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- SV-12.7 has its Playwright tests on the server build and the preview: keyboard only, the filters, 120 events over three pages, axe in both themes.
- Every check on the head commit passes, and `gh pr ready` ran.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The page never says more about a team or a diagram than its reader could see elsewhere.
- The static build has none of it but the preview.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
