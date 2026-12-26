# Part 9: Team settings

## Goal

A team is run from one page that shows each role what it may do.

## Read first

1. This plan's README and part 8's Handoff.
2. TM-01.8, TM-02.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `routes/settings/+layout.svelte` has the navigation and the signed-in user; the update section is the newest pattern for a section.

## Code

Files: `apps/web/src/routes/settings/teams/`, `features/teams/`, `features/design-preview/`, `i18n/en.ts`, `apps/web/tests/server/team-settings.spec.ts`.

1. **The list** of one's teams with New team; a first use without any.
2. **A team**: name, members with name, email and role, pending invitations with Revoke, Invite with the link to copy (shown once, and the page says so), Leave, Delete team with its name typed and the number of diagrams.
3. **By role**: what a person may not do is not there; what the server refuses all the same (somebody changed their role meanwhile) says why and reads the page again.
4. **Tests** with the three roles, by keyboard, axe, 360 px, both themes, in the app and the preview.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-02.6 has its Playwright test with three roles.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Teams are free and without a limit: no text hints at anything else.
- Tick this part in README Status and rewrite README Handoff.
