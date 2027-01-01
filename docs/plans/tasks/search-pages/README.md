# search-pages A page for each thing people search for (#1586)

The owner wants the app to be found for searches such as an online database diagram (2027-01-01). A search result is one page for one question, and the site has only the landing page for all of them. The site is sound for crawlers (audit of 2027-01-01), but few of its titles say what people look for. After this task they do, and it has six new pages and its examples, each with an answer that can be used at once: an example, its diagram, the steps, and a way into the app.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue search-pages part N from docs/plans/tasks/search-pages/README.md.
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
| Worktree | `worktrees/search-pages` | 2027-01-01 |
| Branch | `feat/search-pages` from `feat/landing-seo` at `1f06f57a`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1586] summary` | 2027-01-01 |
| Pull request | #1592 (draft; part 5 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #1586; part sub-issues #1587 to #1591 (label `part`) | 2027-01-01 |
| Criteria | WS-02 and WS-10 stay true; no new ones, since WS-02 is Accepted (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/search-pages`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1586] merge develop into feat/search-pages"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/search-pages/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Only `website/`, `packages/usage-analytics/` (the list of page names), `docs/plans/07-site.md` and this plan. Part 1 also the front matter of `docs/wiki/` (not its text), `scripts/index-now.ts` with its test and `.github/workflows/website.yml`; part 4 may read `apps/web/` and not change it. `PROGRESS.md` stays the adviser's.
- People first: each page is useful to somebody who never opens the app. Say only what works today; every claim agrees with `docs/wiki/`. No other diagram product is named.
- The look is the landing page's: its components, colors and spacing. Nothing new in style. Cards do not move on hover, and on a phone nothing is cut off.
- The branch starts from `feat/landing-seo` (#1581); when that is merged, bring develop in.
- CI has a long queue: push once at the end of a part. This goes before the rule about pushing after every commit.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-foundations.md` | opus | #1587 | Docs titles that say what they are about, addresses AI tools can follow, and search engines told of changes |
| 2 | `part-02-the-frame-and-sql.md` | opus | #1588 | The layout all six share, and `/sql-to-er-diagram/` |
| 3 | `part-03-dbml-and-the-databases.md` | opus | #1589 | `/dbml-editor/`, `/postgresql-er-diagram/` and `/mysql-er-diagram/` |
| 4 | `part-04-examples.md` | opus | #1590 | `/examples/` and a page for each template of the start page |
| 5 | `part-05-ai-laravel-and-ready.md` | opus | #1591 | `/ai-er-diagram/` and `/laravel-migration-generator/`, pictures, and the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 The foundations (2027-01-01; CI on the commit still open)
- [x] Part 2 The frame, and SQL to ER diagram (2027-01-02; CI on the commit still open)
- [x] Part 3 DBML editor, PostgreSQL and MySQL (2027-01-02; CI on the commit still open)
- [x] Part 4 Diagrams to look at and open (2027-01-02; committed and not pushed, CI still open)
- [ ] Part 5 AI, Laravel migrations, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/search-pages`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): six pages and not one for each database. Reason: SQLite, MariaDB and SQL Server have little of their own to say, and thin pages harm the site; Search Console shows after some weeks whether people look for them.
- D3 (2027-01-01, adviser): no page for `online database diagram`. Reason: that is the landing page's own search, and two pages for one search take each other's place.
- D4 (2027-01-01, part 1): a page counts as changed for IndexNow when its readable text differs from the live page's, compared in `website build` before the deploy and sent in `website live` after it. Reason: the HTML differs with every build (names of scripts), and only the docs have a day of their own in the sitemap.
- D5 (2027-01-02, part 2): a link to a page inside the app is written `/app/?route=tools/sql-to-diagram` (`appPageLink`). Reason: the host has a file for the app's first page alone, so the plain address answers 404 before it leads on, which the link check and search engines count as broken.
- D6 (2027-01-02, part 2): `related` may be empty until the pages it leads to exist. Reason: this is the first page; parts 3 to 5 fill it to two each.
- D7 (2027-01-02, part 3): what an example loses on purpose is `importLog`, the app's own message word for word, and the page shows it under the example. Reason: the visitor sees the same message when the example opens.
- D8 (2027-01-02, part 3): DBML examples are read in the unit tests by `core.wasm` and `dbml.wasm` (`wasm-core-in-process.ts`). Reason: the TypeScript core reads no DBML. Without the modules that one test is skipped; in CI another test fails when they are missing.

- D9 (2027-01-02, part 4): Open in the app is a snapshot link (`/app/#snapshot=`) of the template's own file, made while the site is built. Reason: the app has no address for a template, and a link with SQL or DBML would lose the layout. It takes the template of the checkout that the app beside the page is built from, so a stable app never gets a newer file format.
- D10 (2027-01-02, part 4): the pictures are SVG files in both themes, drawn by the app's own image export, and the SQL is the app's own export. `website/scripts/write-example-diagrams.ts` writes them, and a unit test compares them. Reason: a changed template changes its page.
- D11 (2027-01-02, part 4): each design decision carries the SQL it stands on, and a test looks for it in the export. Reason: the sentence stays true of the tables.

## Handoff

- Done: parts 1 to 4. `/examples/` and a page for each of the five templates: picture, every table with a line, three decisions with their SQL, the SQL for PostgreSQL and MySQL, and Open in the app. They are in the sitemap, `/llms.txt`, the breadcrumb and the usage names; the footer has `/examples/`. Each search page leads to an example (`relatedExample`) and each example to a search page (`relatedSearchPage`).
- Checked on the laptop: eslint on the changed files; all unit tests in `website/lib`; no sideways overflow from 320 to 1440 on `/examples/` and `/examples/online-shop/`; pictures of both, of the school at 390 in dark, and of the drawings looked at.
- Not run yet: type check, build and Playwright, so nobody has clicked Open in the app yet; a unit test unpacks each link with the app's own code. New: `website/tests/e2e/examples.spec.ts`; `site-crawl.ts` now takes `.svg` files.
- CI: the Website run 53179356116 on part 3's `6da382ca` was still building at the end of part 4, so nothing of it was mended. Part 5 reads it, or the run after the next push, first. The other runs on that commit were cancelled by the adviser and are no failures.
- Part 4 is committed and not pushed, with the two commits before it; the adviser pushes when the runners are free.
- For the adviser, outside this plan (`apps/web` and the Rust core): SQL converted from PostgreSQL to MySQL can be refused. By MySQL's documented rules, not run against a server: `gen_random_uuid()` stays as a default (Online shop); a check names an AUTO_INCREMENT column (`tasks_not_its_own_parent`, Project tracker); and two foreign keys with two columns point to keys in another column order (`orders_shipping_address_fkey`, `tasks_assignee_fkey`). Both pages say what to change by hand (`sqlNotes`); once the app writes it right, take those notes out. CI runs each template only on its own database (TP-01.5).
- After a change of a template or of the export: `bun scripts/write-example-diagrams.ts` in `website/`. A new template needs its id in `example-ids.ts`, a file in `lib/examples/pages/` and a usage name.
- The online shop's yellow note has more text than fits on it, so its last line is cut in the picture.
- Checked by the adviser on the page of the online shop, its texts and the project tracker's were read and looked at; the Website run on part 3 failed on a type check
- Left: part 5.
- To add a search page: a file in `website/lib/search-pages/pages/`, its entry in `searchPages` and its id in `SearchPageId` (`search-pages.ts`), and a name in `packages/usage-analytics/src/usage-names.ts` (a test fails without it). Sitemap, `/llms.txt`, footer, route and the e2e tests follow from the list.
- The drawn example of a search page: `tables` have a place on a board of 520 by 380, tables one above the other are joined around their right side, so leave about 20 free there. A table in a schema is named with it (`accounts.teams`). `groups` and `notes` are drawn too. A unit test compares all of it with what the app's core reads; a warning must stand in `importLog`.
- Texts of the layouts themselves are on every page and are not compared. Nothing on these pages is about a server, since a build without a release has none (WS-07.9).
- Decisions: D1 to D11.
- Files: `website/lib/examples/`, `website/components/examples/`, `website/public/examples/`, `website/lib/search-pages/`, `website/components/search-pages/` (`breadcrumb.tsx` and `schema-text.tsx` are shared), `website/app/(search)/`. Picture tool: `~/prefetch/dbtablesketch/search-pages/look.ts` (`PAGE=/path/`, dev server on 5190); `svg-look.ts` beside it takes pictures of the SVG files.
- Open questions: none. No changelog line yet for the search pages and examples: part 5 decides on one for all of them. The beta's banner on a search page leads to the stable site's first page and not to the same page (`website/lib/stable-page.ts`), since a stable release may not have it. After the merge look at the two IndexNow steps in `website build` and `website live` (part 1; a failure is a warning there).
