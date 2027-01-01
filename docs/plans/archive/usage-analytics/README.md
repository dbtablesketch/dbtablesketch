# usage-analytics Count visits and use with Google Tag Manager (#1568)

The owner wants to know how people find the website and use the app (2027-01-01), with Google Analytics, loaded by Google Tag Manager. It goes in before 1.0.0, since the stable site's app is built from the release's tag.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue usage-analytics part N from docs/plans/archive/usage-analytics/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/usage-analytics` | 2027-01-01 |
| Branch | `feat/usage-analytics` from `origin/develop` at `218fb910`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1568] summary` | 2027-01-01 |
| Pull request | #1575 (draft; part 4 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | feature #1568; part sub-issues #1571 to #1574 (label `part`) | 2027-01-01 |
| Criteria | WS-11.1 to WS-11.6 (written by part 1), and WS-02.2 as reworded (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/usage-analytics`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1568] merge develop into feat/usage-analytics"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/usage-analytics/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing that a person draws, writes, names or opens may reach Google: no name, id or content of a diagram, no title of a page, no part of an address after `?` or `#`, no text of an error. Only values from the fixed lists of part 1 are ever handed over. This goes before every other wish.
- Self-Hosted never has any of it: no code in its build, no bar, no request, no word about it in its settings.
- No package is added. Google's own snippet is not copied in as it stands: a few typed lines of our own load the container.
- The branch starts from `feat/own-domain` (#1570), which is not merged yet. Do not change what it changes: addresses, `website.yml`'s base path, `playwright.config.ts`.
- The budgets are close: first load 186,104 of 190,000 bytes, all JavaScript 1,196,913 of 1,200,000 with the design preview. The bar and the sender load when the page is idle, never in the first load.
- The rule about a page's copy holds: say only what works today, in plain English.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-what-may-be-sent.md` | opus | #1571 | WS-11 with its criteria, and the package that holds the choice and the only way to send something |
| 2 | `part-02-on-the-website.md` | opus | #1572 | The bar, the footer's link, the page about it, and pages counted on the website |
| 3 | `part-03-in-the-app.md` | opus | #1573 | The same question in the app, its pages and actions counted, and the choice in Preferences |
| 4 | `part-04-the-container.md` | opus | #1574 | The file to import, its steps for the owner, and the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 What may be sent (2027-01-01; CI on its commit still open)
- [x] Part 2 On the website (2027-01-01; CI on its commit still open)
- [x] Part 3 In the app (2027-01-01; CI on its commit still open)
- [x] Part 4 The container, and ready (2027-01-01; CI on its commit still open, and `gh pr ready` waits for it)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/usage-analytics`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the container loads only after the visitor has agreed, and the question is one for the website and the app together, since they share an address. Reason: cookies for statistics need consent in the EU and the UK, and a second question would annoy.
- D3 (2027-01-01, adviser): the repository variables are `GOOGLE_TAG_MANAGER_ID` (`GTM-...`) and `GOOGLE_ANALYTICS_ID` (`G-...`). Both are there with the value `not-set`, and the owner fills them in. A value of another form than an ID counts as none, without an error. Reason: the owner wants the work to go on without them.
- D4 (2027-01-01, adviser): both IDs are handed to the page by the build; the container reads the measurement ID from the page's data. Reason: the container's file in the repository then names no ID, and one variable changes it.
- D5 (2027-01-01, adviser): a browser that sends Global Privacy Control counts as No thanks and is not asked. Reason: it is an answer already given.
- D6 (2027-01-01, adviser): advertising stays off: no Google signals, no ad personalization, and consent is given for `analytics_storage` alone.
- D7 (2027-01-01, adviser): the last part cannot check the real container, since the IDs are not there yet. The adviser does it with the owner, by the steps of WS-11.5.
- D8 (2027-01-01, part 1): the beta's site and app keep an answer of their own, under `next-dbtablesketch.usage-choice`. Reason: WS-04.2, the two share no stored name.
- D9 (2027-01-01, part 1): a docs page is counted only when its path is in the list the site's build gives the sender (`docsPaths`), not in a list written by hand. Reason: an unknown path under `/docs/` could be anybody's words, and a new docs page should need no change here.
- D10 (2027-01-01, part 1): WS-02.2 stays ticked with its new words. Reason: WS-02 is Accepted, and an unticked criterion would fail the acceptance check; its test still proves what it says without IDs.
- D11 (2027-01-01, part 2): `/privacy/` and its footer link are in every build of the site. Without the IDs the page says that Google Analytics is not used. Reason: a deploy is right before and after the owner fills the IDs in, and the sitemap and links stay the same.
- D12 (2027-01-01, part 2): the builds read `GOOGLE_TAG_MANAGER_ID` and `GOOGLE_ANALYTICS_ID` through `scripts/google-ids.ts` and pass them on as `NEXT_PUBLIC_...` and `PUBLIC_...` only when both are IDs. They are in the name of the tagged app's build, so once they are set a pull request builds the stable app without them itself and no longer takes the one `develop` kept.
- D13 (2027-01-01, part 3): `site_version` goes with every page and action, `stable` or `beta` (`siteVersionOf`). Every channel but `stable` is `beta`, also that of a site with one version alone. Reason: the adviser asked for it, and a fixed pair cannot tell more.
- D14 (2027-01-01, part 3): opening or dropping an SQL, DBML or schema.rb file counts as `diagram imported`; opening a `.dbts.json` file counts as nothing. Only a Save a person asks for is counted, not autosave. A tools page counts `diagram created`. Reason: autosave would drown the rest, and the lists have no name for opening a file.
- D15 (2027-01-01, part 3): the app's Playwright tests are in `apps/web/tests/offline/`, on a fourth build there with made-up IDs, and not in `tests/e2e/` as part 3 said. Reason: that job already makes builds of its own, so no new CI job and no new required check is needed.
- D16 (2027-01-01, part 4): where there is no other site to name, `page_referrer` is our home page and never "". Reason: Google's tag takes the browser's own value where one is missing, and whether Tag Manager passes an empty one on is not documented.
- D17 (2027-01-01, part 4): the Google tag has no trigger. Both event tags run it first, with `update` on, as Google's guide for single-page applications does, and the address, title and referrer have defaults in the container. Reason: Google's own events then have the values of the page that was counted last.
- D18 (2027-01-01, part 4): the limit for what the usage analytics add to the first load is 800 bytes, before 600. Reason: 600 was set before any build; the first one measured 800. The two lazy parts are now one file, which made it 787.

## Handoff

- Done: all four parts. Part 4 added `website/analytics/tag-manager-container.json` with its test (WS-11.5), the owner's steps, and a check of the real requests that can be repeated.
- The owner's steps are in one place: `docs/plans/07-site.md`, Usage analytics, Steps for the owner (25 steps, one action a line).
- CI on `3e26bc6f`, read on 2027-01-01: `offline app` passed its size step and 55 of 56 tests. The last one is mended here: the referrer named the site itself where it is not served from dbtablesketch.com. A deep link into the app goes through the site's page for unknown addresses, so a visit that another site sent straight to such a link counts as one from inside our site (its origin is lost, and nothing more is told).
- CI on part 3's commit `8ae12946`, read on 2027-01-01: `website build` passed with its Playwright tests. Mended here: CodeQL (a host looked for in a text, in a test), `js` (`app.d.ts` brought browser types into the service worker's type check) and `offline app` (the first load grew by 800 bytes, over the limit of 600, D18).
- First load, from `offline app`: 181,902 bytes with the usage analytics and 181,115 without, of 190,000, so 787 more; all JavaScript 915,182 and 909,939. Before the two lazy parts became one file it was 800 more.
- Pictures: the four of the website and the eight of the app were looked at on 2027-01-01 and are fine.
- Not passed yet on the head commit: every check, since this push starts them again. Read `js` and `offline app` first.
- Checked on the laptop: eslint on the changed files, the package's 23 tests and the 13 tests of the changed scripts.
- Only the real IDs can show these (D7):
  - that `"false"` as a text turns `send_page_view`, `allow_google_signals` and ad personalization off; exports have it so for the first
  - what Google's own events (`session_start`, `first_visit`, `user_engagement`) carry
- For that, after the owner's steps: `cd apps/web && nvm use && ANALYTICS_SITE_URL=https://dbtablesketch.com/ bun run check:live-analytics`. It prints every request to Google with its address, title and referrer, and fails on made-up words, a diagram's id or anything that is not in our lists. It has never run. No CI job runs it, and each run counts as a visit.
- The owner imported the container file without an error on 2027-01-01 and has not published it yet; it has not changed since, so nothing has to be imported again. `GOOGLE_TAG_MANAGER_ID` is set, `GOOGLE_ANALYTICS_ID` is not, so no build counts anything. Of the owner's steps 1 to 10, 17, 20 and on are left, as far as part 4 knows.
- Left: every check on the head commit, then `gh pr ready 1575`. #1570 is merged (`8ccc461d`) and `develop` is merged in.
- For the adviser: `roadmap-issue-numbers.json` names #1568 for WS-11 (the sync's state may lack the hash and the item), so the next sync makes no double. It replaces the title and text of #1568 by the plan's and puts it on the board. `PROGRESS.md` still says 339 features and 1453 criteria; it is 340 and 1459.
- Decisions: D1 to D18.
- Files: (part 4) `website/analytics/tag-manager-container.json`, `scripts/tag-manager-container.test.ts`, `scripts/analytics-requests.ts` and its test, `apps/web/playwright.live-analytics.config.ts`, `apps/web/tests/live-analytics/`, `apps/web/src/lib/features/usage-analytics/usage-components.ts`, `packages/usage-analytics/src/` (`usage-names.ts`, `send-usage.ts`), `scripts/usage-analytics-size.ts`, `docs/plans/07-site.md`, `docs/plans/04-decisions.md`.
- Open questions: none.
