# Part 9: Team settings

## Goal

A team is run from one page that shows each role what it may do.

## Read first

1. This plan's README and part 8's Handoff.
2. TM-01.8, TM-02.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `routes/settings/+layout.svelte` has the navigation and the signed-in user; the update section is the newest pattern for a section.
- **`docker image` failed on `539e8866`**, which part 8 did not see yet: the image has 17,709,353 bytes gzip, over `compressedBytes` of 17,670,000, so `docker passed` fails too. First check that nothing went in that the server does not need (a dependency, debug symbols, the design preview in the image); then raise the budget in a commit of its own by the rule its `$comment` names, with the numbers in Handoff and a decision (owner, 2026-12-24: a size budget may rise when the feature needs it).
- From part 8: the browser tests of the invitation page and `settings-pages.spec.ts` had not run yet, nor had `rust (ubuntu-latest)`. Read them first; look at the `server e2e` run again right before your push and let it finish first if it is still running.
- A last owner who wants to leave gets the reason and what to do (make somebody else an owner, or delete the team), not only a refusal.
- The dialog of deleting an account (TM-01.9) names the teams that go with it and those that hold it up; Handoff says which answer is still missing for it. Keep the server's part of it small.
- The invitation's link is shown once: closing the dialog must not lose it by a stray click, and Copy says that it worked.
- `CHANGELOG.md` gets its line about teams when part 10 is done, written there.
- Begin with the check runs of the branch's newest commit (the handover after `67e405bc`; its push cancels the run of the one before).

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
