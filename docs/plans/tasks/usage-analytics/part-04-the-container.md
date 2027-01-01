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
- From the adviser, 2027-01-01 at 21:10:
  - Part 3 is pushed as `8ae12946`, and nothing of parts 2 and 3 but `website build` of part 2 has run in CI. Read `js`, `offline app` and `website build` of it before you push, and mend what fails. Commit as you go; push once the run has shown those three, since a push replaces it.
  - Look at the pictures of the question yourself (`gh run download`, `usage-question-pictures-app` and `usage-question-pictures-website`, into `~/prefetch/dbtablesketch/usage-analytics/`), and mend what looks wrong: cut text, the bar over a control, unequal buttons, poor contrast.
  - The referrer: an empty value may make Google's tag take the browser's own. Where there is nothing to tell, consider handing over our own home page's address, which Analytics takes for a visit inside the site, in place of "". Whatever you choose, a test holds it, and WS-11.4's words still fit.
  - Google's tag also sends events by itself (`user_engagement`, `session_start`, `first_visit`): the configuration itself has to hold our address, title and referrer, and they have to change with each page that is counted, or those events keep the first page's.
  - For the real container the adviser needs a check that can be repeated: `scripts/check-analytics-requests.ts` or a Playwright file that no CI job runs, which opens a given address, accepts, opens the editor with a diagram of made-up words, and prints every request to Google with its address, title and referrer, and fails on those words, a diagram's id, `?` or `#`.
  - The owner's steps are for somebody who has never used Tag Manager: one action a line, with the names the buttons have. The owner already knows: both IDs go into the repository's variables, Enhanced measurement is off, no tags of their own.
  - The pull request starts from #1570. Mark it ready only when that is merged and every check on the head has passed; else end with what is open.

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
