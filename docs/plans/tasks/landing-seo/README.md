# landing-seo The landing page in the words people search for (#1576)

The owner asked on 2027-01-01 to make the landing page best for search engines, with proper keywords, and for a way to support the project with money. After it the page says in its title, headings and texts what the tool is in the words people type, answers their questions, and can lead to a page where somebody supports the project. The look stays as the owner made it.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue landing-seo part N from docs/plans/tasks/landing-seo/README.md.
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
- [ ] Part 2 Questions and links
- [ ] Part 3 Support the project
- [ ] Part 4 Checked, shown and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/landing-seo`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the phrases come from a search engine's suggestions and not from numbers of searches, which need a paid or signed-in tool. Reason: they show what people type, in the order the engine gives; Search Console shows the real numbers after some weeks.
- D3 (2027-01-01, adviser): the h1 stays. Reason: the owner chose it, and the title, the first paragraph and ten h2 carry the phrases.
- D4 (2027-01-01, adviser): the support block waits for an address. Reason: the site shows only what works, and the owner has no account yet.
- D5 (2027-01-01, adviser): the owner looks at the page before it is merged. Reason: the owner's rule for this page (2026-12-30).

## Handoff

- Done: part 1. New title (49 characters) and description (147), ten new h2, the hero's first sentence, and the description of every section except the comparison and presenting, which stay. `searchPhrases` in `website/lib/landing/search-phrases.ts` lists 20 phrases; the new test in `website/tests/e2e/search-engines.spec.ts` finds each in the built HTML without its scripts, in the title, the headings or the rest of the text. `07-site.md` has the new headings.
- Checked on the laptop: eslint on the changed files, and the unit tests of the metadata and the design demo. Not run yet: the type check, the website build and every Playwright test, the new one too. CI on the commit of part 1 is still open.
- Checked by the adviser on the headings, title, description and the list of phrases were read in the diff; CI on the commit was still open
- Left: parts 2 to 4.
- For part 2: read the check runs of part 1's commit first and fix what failed. A phrase that stands only in a section shown with a release (editions, working together, comparison) does not go into `searchPhrases`, since a build without a release has no such section. The heading of a new section also goes into the table of `07-site.md`.
- For part 4: the new h2 are longer than the old ones, so look at how they wrap on a phone.
- Decisions: D1 to D5.
- Files: `website/lib/page-metadata.ts`, `website/lib/landing/search-phrases.ts`, `website/components/landing/*-section.tsx`, `website/tests/e2e/search-engines.spec.ts`, `docs/plans/07-site.md`.
- Open questions: none.
