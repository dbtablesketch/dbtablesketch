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
