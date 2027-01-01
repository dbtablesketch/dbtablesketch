# Part 4: The container, and ready

## Goal

The owner imports one file and sees the numbers.

## Read first

1. This plan's README and part 3's Handoff.
2. Part 3's Handoff.
3. `docs/plans/07-site.md`, how the site is described.
4. The files the Code section names.

## Known facts

- Tag Manager imports a container as JSON, as its own export writes it (`exportFormatVersion` 2, `containerVersion` with `tag`, `trigger` and `variable`). Look its present form up in Google's documentation and in published exports, and mark what was not tried as (verify).
- The Google tag's type is `googtag`, a GA4 event's `gaawe`, a data layer variable's `v`, a custom event trigger's `CUSTOM_EVENT` (verify).
- Values of our own events show in Analytics' reports only once they are registered there as custom dimensions.
- Google Analytics sends events of its own, such as the time on a page, with the address and the title it was set up with: so the tag itself has to have ours, and not only the events.

## Code

Files: new `website/analytics/tag-manager-container.json`, new `scripts/tag-manager-container.test.ts`, `docs/plans/07-site.md` (a section Usage analytics), `CHANGELOG.md`, `docs/plans/04-decisions.md` (D41 if something changed).

1. **The container**: variables for the values of part 1 alone; the Google tag with the measurement ID from the page's data, its own page view off, page address, title and referrer from our values, and signals and ad personalization off; one tag for pages and one for actions.
2. **The test**: no variable of the page's address, title, referrer, a click or a form, no HTML tag, no script of anybody, every name the same as in the package.
3. **The owner's steps** in `07-site.md`: import, preview, publish, register the custom dimensions, turn Enhanced measurement off, what to look at to see that it works, and who should have access.
4. **The changelog**: one line under Added, for people who use the website: that it asks, and that Self-Hosted has nothing of it.
5. **The description** of the pull request, every check read, `gh pr ready`.

## Steps

1. `git pull` on `feat/usage-analytics`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- WS-11.5 has a passing test.
- Every check on the head commit passes, and `gh pr ready` ran.
- Handoff has the owner's steps in one place and says what only the real IDs can show.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
