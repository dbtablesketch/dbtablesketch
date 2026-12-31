# Part 4: In the app, and ready

## Goal

A person uploads a photo once and is known by it everywhere on the server.

## Read first

1. This plan's README and part 3's Handoff.
2. AC-07 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. Parts 1 to 3 in Handoff (`git log -p docs/plans/archive/profile-photo/README.md`).
4. The files the Code section names.

## Known facts

- The account page is `apps/web/src/lib/features/accounts/account-page.svelte`, and the settings' session holds the signed-in user, from which the account menu takes the photo: both show the new one at once.
- A photo with a place in its metadata: the test writes an Exif block into a small JPEG by itself.
- The photo's own address is on the server's origin; look whether the app's content security policy, where there is one, lets it and the look before Save (`blob:`) through.
- `website/lib/landing/feature-comparison.ts` has groups `inBoth`, `onServer` and `differs`: a small detail needs no row, so look whether accounts have one that can say it.
- Work locally: nothing is pushed, no pull request is opened (README, Local only for now). This last part ends when everything is written and the local checks pass: write the pull request description into `~/prefetch/dbtablesketch/profile-photo/body.md` and leave `gh pr ready` and the reading of CI to the adviser.
- AC-07.7 has its server half alone: the Users page needs the action Remove photo in the menu of a person who has one, with a question before it, in the design preview too.
- The panel of proposals is not on this branch: leave it out, the adviser brings both together after the merge of `feat/proposals-panel` and Handoff names the files already.
- No test of parts 1 to 3 has run.

## Code

Files: `apps/web/src/lib/features/accounts/account-page.svelte`, `account-menu.svelte`, `apps/web/src/lib/features/presence/`, `discussions/`, `teams/`, `users/`, `sharing/`, `proposals/`, `apps/web/tests/server/profile-photo.spec.ts`, `profile-photo-everywhere.spec.ts` (new), `CHANGELOG.md`.

1. **The section** on the account page with the real requests, by keyboard too.
2. **`PersonAvatar`** in every place of AC-07.6.
3. **The tests**: what is sent, three people, a photo that fails, Remove, an admin's Remove, axe in both themes.
4. **Changelog and plan docs**; `docs/wiki/` stays as it is.
5. **The description** of the pull request, every check read, `gh pr ready`.

## Steps

1. `git pull` on `feat/profile-photo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Each criterion of AC-07 has a passing test that names it, listed in Handoff.
- `firstLoadGzipBytes` holds without a change of its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The static build has none of it (a test looks for a mark).
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
