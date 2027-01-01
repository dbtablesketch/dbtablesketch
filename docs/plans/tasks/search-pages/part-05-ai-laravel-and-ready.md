# Part 5: AI, Laravel migrations, and ready

## Goal

The last two pages, all six looked at, and every check green.

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/wiki/ai-and-programs/your-own-ai.md`.
3. `docs/wiki/editor/export.md`, Laravel migrations.
4. The files the Code section names.

## Known facts

- Typed most: ai er diagram generator (free, from text), ai database schema generator; laravel migration generator (online, from database).
- First: the Website run 53179356116 on part 3's `6da382ca` failed in `website build`: `next build` of the fixture site ends with "Failed to type check." and the log does not show the error. So one type check of `website/` may run on the laptop, through the lock below, and is repeated until it is clean (part 4's files are in it too). Make the log show such an error, if that is a small change in `website/scripts/build-fixture-sites.ts` or its caller.
- Commit and do not push until the whole part is done; then push once and wait for every check on that head, which is the last part's job.
- eslint and the unit tests of changed files may run on the laptop, one at a time through `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. No build and no Playwright.
- The app's wrong MySQL text that part 4 found is mended in a task of its own, in another worktree. Leave `sqlNotes` as they are: the adviser takes the MySQL notes out once that is merged.
- The online shop's yellow note is cut in its picture: leave it, the template is the app's.
- One line in `CHANGELOG.md` under `[Unreleased]` for all search and example pages together.

## Code

- `/ai-er-diagram/`: the prompt to copy, an answer and its diagram, and that nothing changes before one applies it. It says plainly that the AI is the visitor's own chat and not ours.
- `/laravel-migration-generator/`: a table and the migration the app writes for it, compared by a test with what the core exports, as `dialect-examples.test.ts` does.
- Links from the landing page's sections to the page of the same subject, one each, in place of a docs button where there would be two.
- Pictures of all six at 390 and 1256, light and dark, into `~/prefetch/dbtablesketch/search-pages/pictures/`; look at each.

## Steps

1. `git pull` on `feat/search-pages`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Lighthouse's limits hold for the landing page and for one of the six
- `07-site.md` has a section about these pages and when a new one is worth it
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
