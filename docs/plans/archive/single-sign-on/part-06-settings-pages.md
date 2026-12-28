# Part 6: The settings pages

## Goal

An admin sets it up, and a team chooses its groups, without reading a manual.

## Read first

1. This plan's README and part 5's Handoff.
2. TM-08.1, TM-08.8, TM-10.1 and TM-10.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. `docs/plans/11-ui-architecture.md`, Design preview parity.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/settings/email-section.svelte` with `email-settings-state.svelte.ts` and its preview (`load-preview-email.ts`) are the pattern, `set by the environment` too.
- `apps/web/src/lib/features/teams/team-settings.svelte` has the team's page.
- Do not push before the run of `a6d21885` has ended and is read whole. Windows has not come to its end on this branch since part 2: its later test files have to have a result now. Look whether the CodeQL alert is gone.
- The locks of teams and people (`tm_10_3_sign_ins_and_changes_of_a_team_at_once_wait_for_each_other`) matter on PostgreSQL alone: read that test's lines in the PostgreSQL job, not only the job's colour.
- Correct in the settings what an admin sees before anything is saved: turning `password_sign_in` off names `people_not_connected`, and says that instance admins can still use theirs. An admin who is not connected and turns it off is not locked out, but say it.
- Removing the provider, or naming no claim any more, leaves the members from the provider in their teams and lets people change them by hand (D32): the section says so before it is saved.
- The sentences of the audit log from parts 4 and 5 and this part's screens go into the design preview, with a way to open each (`/design-preview/...` or `?show=`); list the addresses in Handoff for the owner's look.
- JavaScript: this branch and `live-editor` (#1213) both have 1,010,000 as their budget, and each uses nearly all of it for its own code. Load both sections and their client only on the server's build where a page needs them, and set the budget once from the measurement; whoever merges second adds the two up.
- `live-editor` changes `diagram-editor.svelte`, the canvas and `features/live/`: stay out of them.
- Begin with the check runs of `a6d21885`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/settings/single-sign-on-section.svelte`, `single-sign-on-settings-state.svelte.ts`, `apps/web/src/lib/features/teams/provider-members.svelte`, `apps/web/src/lib/server-api/single-sign-on-client.ts`, `apps/web/src/lib/i18n/single-sign-on-messages.ts` (new), their previews, `apps/web/tests/e2e/single-sign-on-preview.spec.ts`, `apps/web/tests/server/settings-single-sign-on.spec.ts` with a fake provider in the test (new).

1. **The preview** of both sections in each state: empty, set, by the environment, unreachable, the secret to be entered again.
2. **The section**: the fields in the order they are needed, the redirect address to copy, and the fields' errors beside them.
3. **Turning password sign-in off** asks first and says how many people have not connected yet.
4. **The team's section**: values with a role, and removing one asks first with TM-10.6's sentence.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Playwright tests for both sections, axe at 360 in both themes, and keyboard use of each dialog.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The secret is never in the page after saving, not in a field's value either.
- Tick this part in README Status and rewrite README Handoff.
