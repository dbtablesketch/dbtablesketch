# landing-seo The landing page in the words people search for (#1576)

The owner asked on 2027-01-01 to make the landing page best for search engines, with proper keywords, and for a way to support the project with money. After it the page says in its title, headings and texts what the tool is in the words people type, answers their questions, and can lead to a page where somebody supports the project. The look stays as the owner made it.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue landing-seo part N from docs/plans/archive/landing-seo/README.md.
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
| Worktree | `worktrees/landing-seo` | 2027-01-01 |
| Branch | `feat/landing-seo` from `origin/develop` at `6f76ba42`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1576] summary` | 2027-01-01 |
| Pull request | #1581 (draft; part 4 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #1576; part sub-issues #1577 to #1580 (label `part`) | 2027-01-01 |
| Criteria | WS-02.1 to WS-02.3 and WS-10.1 to WS-10.3 stay true; no new ones, since WS-02 is Accepted (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/landing-seo`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1576] merge develop into feat/landing-seo"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/landing-seo/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Only `website/`, `docs/plans/07-site.md`, `docs/plans/acceptance/08-distribution-website.md` (the words of WS-02.1) and, in part 3, `.github/workflows/website.yml`. `PROGRESS.md` stays the adviser's.
- Words for people first. A phrase stands where a person expects it, once or twice on the page; no list of keywords, no hidden text, no `keywords` meta tag.
- Say only what works today, in plain English for developers; no other diagram product is named, also not in code or comments.
- The owner made this page with much care: layout, colors, pictures, demos, buttons and the h1 stay. Cards do not move on hover. On a phone nothing is cut off.
- CI has a long queue: push once at the end of a part. This goes before the rule about pushing after every commit.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-words.md` | opus | #1577 | Title, description, headings and texts, and a test that holds the phrases |
| 2 | `part-02-questions-and-links.md` | opus | #1578 | A section of questions with short answers, links into the docs, and the structured data |
| 3 | `part-03-support-the-project.md` | opus | #1579 | A block, a footer link and GitHub's Sponsor button, all from one address |
| 4 | `part-04-checked-shown-and-ready.md` | opus | #1580 | Pictures of the page for the owner, every check green, the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 The words (2027-01-01)
- [x] Part 2 Questions and links (2027-01-01)
- [x] Part 3 Support the project (2027-01-01)
- [x] Part 4 Checked, shown and ready (2027-01-01)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/landing-seo`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the phrases come from a search engine's suggestions and not from numbers of searches, which need a paid or signed-in tool. Reason: they show what people type, in the order the engine gives; Search Console shows the real numbers after some weeks.
- D3 (2027-01-01, adviser): the h1 stays. Reason: the owner chose it, and the title, the first paragraph and ten h2 carry the phrases.
- D4 (2027-01-01, adviser): the support block waits for an address. Reason: the site shows only what works, and the owner has no account yet.
- D5 (2027-01-01, adviser): the owner looks at the page before it is merged. Reason: the owner's rule for this page (2026-12-30).
- D6 (2027-01-01, owner through the adviser): the support block names three things the money pays for: the domain, the tools and services behind the development, and the time. It names no product or kind of tool, no amount and no goal.
- D7 (2027-01-01, owner through the adviser): shared links get full tags. `og:title` of the website's pages is `<title> | DBTableSketch`, and the website's app gets tags of its own in the built page. The rule that only `website/` changes is lifted for `apps/web/vite.config.ts`, `page-sharing-tags.ts` and its test. The app's page gets no plain description, since the tools pages write one while they run. A server's app stays as it is. Reason: a shared link to the app showed a bare name.
- D8 (2027-01-01, owner through the adviser): the title and the description say online, and the features' text has "online database diagram". The stable site's pages let a search result show a large picture and any length of text, and the site gets `og:locale`, its name, its color in both themes and PNG icons. The docs pages get a BreadcrumbList, where a folder has the address of its first page, since folders have no page. The publisher is a `Project`, schema.org's kind of organization with no company behind it. No keywords tag, hidden text, ratings or other product's name. Reason: the owner wants to be found for searches such as "online db diagram".

## Handoff

- Done: parts 1 to 4. Part 4 looked at the page at 320, 390, 768, 1024, 1256 and 1440, light and dark. Nothing is cut off and nothing scrolls sideways. Three headings took three lines at 390, so they are shorter now: "PostgreSQL and MySQL ER diagrams", "A free database design tool" and "Design databases together, self-hosted". Section headings balance their lines (`text-balance` in `section-heading.tsx`), so none leaves one word alone on a phone. The features' text says "with no account" again, which its heading no longer does.
- Pictures for the owner: `~/prefetch/dbtablesketch/landing-seo/pictures/for-the-owner/`. `page-light.png` and `page-dark.png` show the page as it goes live, without the support block; `support.png` shows the last section with a made-up address; `questions.png` has one question open; `phone.png` is the hero and three sections at 390. Every section at 390 and 1256 is one folder up.
- CI: the first run on part 4 failed on the formatting of `section-heading.tsx`, which is mended. The pull request is marked ready only after every check on its head commit passed; its description has the Lighthouse scores of that run. On `1f06f57a` they were 99 in performance and 100 in accessibility, best practices and SEO. `both-versions.spec.ts` took every robots element for a `noindex`, and now looks for `noindex` itself. #1585 is merged into this branch. The newest run on `develop` (53169049338) had 100 in performance, accessibility, best practices and SEO.
- Tags of shared links (D7): `withSharingTags` in `apps/web/src/lib/page-sharing-tags.ts`, called in `apps/web/vite.config.ts`, and `og:title` in `website/lib/page-metadata.ts`. The app has the domain in a constant of its own, which a test compares with `siteOrigin`. The line in `CHANGELOG.md` is for these.
- More for search engines (D8): `website/lib/page-metadata.ts` (words, robots, locale), `website/app/layout.tsx`, `website/lib/docs/docs-trail.ts`, `website/lib/structured-data.ts`, and `icon1.png` and `apple-icon.png` in `website/app/`, drawn by `scripts/draw-web-app-icons.ts`. The pictures were taken before the features' text changed by a few words.
- Left: no part. The owner looks at the pictures before the merge (D5). The support block stays hidden until there is an address (D4).

For the owner, the headings:

| Before | After |
|---|---|
| Title: DBTableSketch: open source ER diagram tool for databases | Free Online ER Diagram Tool, Open Source \| DBTableSketch |
| Design your database on a canvas or in code | The same (D3) |
| See it at work | An ER diagram editor for the whole schema |
| In the browser, or on your own server | Use it online, or self-host it |
| From a dump to a diagram and back | SQL to ER diagram, and back to SQL |
| Draw it or write it | Draw the diagram, or write it in DBML |
| Bring your own AI, keep control | Design your database schema with AI |
| Explain your schema, live | Present your ER diagram, live |
| Works with your database | PostgreSQL and MySQL ER diagrams |
| What you can do today | A free database design tool |
| Self-host it, design together | Design databases together, self-hosted |
| Every feature, side by side | The same |
| None | Questions about the ER diagram tool |
| Free for everyone, every feature | Free and open source, every feature |

The questions: Is DBTableSketch free? How do I make an ER diagram from SQL? Which databases does it work with? What is DBML, and can I edit it here? Can AI design my database schema? Where are my diagrams kept? Can I host it myself? Can I export migrations?

What would help next, outside of this page:

1. Give the sitemap to Search Console once the new domain is live. After some weeks it shows what people really typed (D2).
2. A page of its own for SQL to ER diagram, and one for each database, each with its own example.

- When the owner has an account (not in this plan):
  1. Set the repository variable `SUPPORT_ADDRESS` to its `https:` address, then run the Website workflow on `develop`.
  2. Write `.github/FUNDING.yml` with one line: `custom: ["<the address>"]`, or for an Open Collective account `open_collective: <its name>`. GitHub shows its Sponsor button from that file.
  3. Add to `README.md`: `DBTableSketch is free, with every feature. If you want to help pay for the domain, the tools and services behind the development, and the time that goes into it, you can [support the project](<the address>).`
- Decisions: D1 to D8.
- Files: part 4 changed `website/components/landing/section-heading.tsx`, `features-section.tsx`, `work-together-section.tsx`, `works-with-section.tsx`, `website/lib/landing/search-phrases.ts`, `docs/plans/07-site.md`.
- Open questions: none.
