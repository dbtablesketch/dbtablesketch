# Part 6: Manage access

## Goal

An admin of a diagram gives, changes and takes access in one list, and sees what each person really has.

## Read first

1. This plan's README and part 5's Handoff.
2. TM-04, TM-07.3 and TM-07.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. SH-02.2 to SH-02.6 in the same file.
4. The files the Code section names.

## Known facts

- `features/sharing/manage-access-dialog.svelte` and its state `diagram-access.svelte.ts` serve the app and the preview (`preview-access.ts`); a choice is shown at once and put back when it is refused.
- `lib/server-api/teams-client.ts` has `TeamsClient`; grants have no requests yet.
- The check runs of `88b3a125` are complete: 60 of 62 passed, with every test of parts 1 to 5 on SQLite, PostgreSQL and Windows. Only `acceptance` failed (and `passed`, which follows it): `tests/diagram_invitations.rs` and `tests/guests.rs` are in neither `databaseTestFiles` nor `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. Both use a real database, so add them to `databaseTestFiles` in a commit of its own, before the part's work (`test:[#170] ...`). The step after it, `scripts/acceptance.ts`, has therefore not run yet for parts 4 and 5.
- In `features/access/grants/service.rs` a blank line is missing before `leave`; add it in the same commit.
- `email-sending` is at its last part and will probably merge first. It puts its texts into `i18n/email-messages.ts`; keep yours in `people-messages.ts`, and touch `en.ts`, `performance-budgets.json` and `CHANGELOG.md` as little as possible. It raises `totalGzipBytes` to 920,000 for itself, so write the bytes this task adds into Handoff: the later merge adds both.
- After a guest is removed, read the access list again, since their pending invitation goes with them (D12).
- Begin with the check runs of `88b3a125`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/sharing/` (a state and a list of their own for people and groups), `apps/web/src/lib/server-api/access-client.ts`, `apps/web/src/lib/features/design-preview/preview-access.ts`, `apps/web/src/lib/i18n/people-messages.ts`, `apps/web/tests/server/manage-access-people.spec.ts`.

1. **People and groups** above General access: owners and admins of the team as one fixed line, then the entries with a level choice and Remove, and a search by name or email among the team's own.
2. **What a person really has** stands with its source ("Can edit, from Everyone"); less than a group gives says "Still can edit, from Everyone.".
3. **At once and back**: as SH-02.2, for each entry alone, so two entries can be on their way together.
4. **Private** says "Only people with access can open it" for a team's diagram or one with guests.
5. **Removing one's own grant** asks first. **403 on a change** closes the dialog with "You can no longer manage access to this diagram." and turns the editor to the level that is left.
6. **Keyboard and names**: "Access for Ana, can edit"; axe; 360 px; both themes; the preview with a team of its own.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-04.3 to TM-04.5, TM-04.7 and TM-07.4 have Playwright tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The dialog and its texts load only when it is opened, on a server.
- Tick this part in README Status and rewrite README Handoff.
