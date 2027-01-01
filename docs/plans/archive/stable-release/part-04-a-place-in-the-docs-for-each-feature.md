# Part 4: A place in the docs for each feature

## Goal

Everybody can see what the user docs do not say yet.

## Read first

1. This plan's README and part 3's Handoff.
2. WS-03.4 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. `docs/plans/acceptance/README.md`, Status.
4. The Handoff in `docs/plans/archive/user-docs/README.md`.
5. The files the Code section names.

## Known facts

- There were 336 features on 2026-12-31 and 40 pages. A heading's id is the website's; `readUserDocs` in `scripts/user-docs-file.ts` gives pages with headings and ids, so the test needs no build.
- The test goes into the suite that every pull request runs, and has to stay true: a feature accepted later without an entry fails it, and so does a heading that was renamed.
- The test holds only from the last part on: until then the list has a third kind, `"missing"`, that the last part takes out of the test.
- Features that a user needs nothing of are the build's and the repository's: CR, PF, DR but for the update check, much of TH and WS. A reason is one short sentence, and features of one kind may share it.
- Work through the list by the files of `docs/plans/acceptance/`, one after another, and commit after each: the session must not hold all of them at once.
- First bring the features in, in this order: `git merge feat/merge-changes -m "chore:[#1270] merge feat/merge-changes into feat/stable-release"` (it has develop `31776712` in it), then `git merge feat/guided-tour -m "chore:[#1270] merge feat/guided-tour into feat/stable-release"` (it has the offline app). Conflicts are known in `app.d.ts`, `vite.config.ts` and the comment of `performance-budgets.json`: keep both sides, `bun run dev` with the preview and the published builds without it, and run the unit tests of the setting and of the offline app's setting after it. This branch merges last, so change nothing that the others brought.
- With that every feature of 1.0.0 is on this branch but `steady-zoom` and `duplicate-relationship-lines`, which need no docs.
- **Commit, and do not push**, and do not wait for CI: run 53106711026 (Windows and macOS) is open. Look at it once right before you end and mend what has failed.
- A double click on a `.dbts.json` file opens nothing in the installed app with Chromium as it is (Handoff of `offline-app`): the list has no docs for it, with that reason.
- The list is long: work file by file through `docs/plans/acceptance/` and commit after each, as the part says.

## Code

Files: `docs/wiki-coverage.json`, `scripts/wiki-coverage.ts`, `scripts/wiki-coverage.test.ts` (new), `package.json` when the check gets a script.

1. **The form**: `{ "feature": "TB-11", "page": "editor/tables.md", "heading": "Resize a table" }`, or `"noDocs": "<reason>"`, or `"missing": "<what is missing>"`.
2. **The check**: every accepted or built feature once, no unknown one, each page and heading there.
3. **The list** of all features, looked up in the pages and not guessed from their titles: the heading's text has to describe the feature as it is today.
4. **The gaps** in Handoff, sorted into parts 5, 6 and 7, with the pages that are wrong by now.

## Steps

1. `git pull` on `feat/stable-release`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The check passes with its three kinds, and has unit tests for each thing it finds.
- Handoff has the number of features by kind.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Ten entries picked at random were read again: the section says what the feature does.
- Tick this part in README Status and rewrite README Handoff.
