# Part 5: Beside a proposal, and ready

## Goal

The people in a proposal have their photo too, and the whole task is proven in CI.

## Read first

1. This plan's README, Handoff first: it names what is left for the proposals and which tests have never run.
2. AC-07.6 in `docs/plans/acceptance/02-diagrams-and-storage.md` and PR-02.1 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `feat/proposals-panel` is merged into this branch at `6f158683`. It goes to `develop` first, as #1431. When it has more commits or is in `develop`, merge `develop` in before you mark this one ready.
- `ProposalParticipant` in `features/proposals/proposal.ts` has no photo. `server-api/proposals-client.ts` reads `avatar_id` of `sent_by` and `closed_by` with `photoOf`; the server sends both already.
- A program's proposal has in `sent_by` the photo of the person whose token sent it. Show none for that sender: the row names a program.
- The Proposals panel is 17,167 of 18,000 bytes, and that budget stays. `PersonAvatar` is shared with the people in a diagram.
- The rows of the preview and the editor are the same components (CV-19); `design-parity-proposals.spec.ts` compares them. The fake people of the preview keep their names (D5).
- None of the tests of parts 1 to 4 has run. Handoff says which to look at first, the turned picture (`imageOrientation` with `resizeWidth`) before the others.
- The `performance` job prints its processor. When only speed tests fail that this task does not touch, do not run them again: write the processor and the numbers into Handoff (#1485).

## Code

Files: `apps/web/src/lib/features/proposals/proposal.ts`, `proposal-sender.svelte`, `proposal-head.svelte`, `fake-proposals.ts`, `apps/web/src/lib/server-api/proposals-client.ts` and its test, `apps/web/tests/server/profile-photo-everywhere.spec.ts`.

1. **The photo** beside the person who sent a proposal and the one who closed it, in the list and in the head of its review; initials without one, none for a program.
2. **The tests**: the client reads the photo's id, and a proposal goes into `profile-photo-everywhere.spec.ts`.
3. **CI**: push, open the draft pull request with `~/prefetch/dbtablesketch/profile-photo/body.md` as its description and the title `feat:[#1448] a photo for the avatar`, and mend what the tests of all five parts find.
4. **The description**: proposals are in it now, so take the paragraph about them out.

## Steps

1. Follow the Code section.
2. Run the local checks the README names. No Rust should change; when it does, `cargo clean` afterwards.
3. Commit, push, open the pull request, write its number into Base.
4. Read the check runs of the head commit, mend, push again.
5. Tick this part, rewrite Handoff with the tests that prove each criterion, push, and run `gh pr ready` once every check of the head commit has passed.

## Done when

- Each criterion of AC-07 has a passing test that names it, listed in Handoff.
- No size or speed budget was widened.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No public answer has a photo or its id.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
