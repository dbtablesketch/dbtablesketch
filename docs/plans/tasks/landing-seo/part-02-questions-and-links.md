# Part 2: Questions and links

## Goal

The questions people type have an answer on the page, and the page leads to the docs page that says more.

## Read first

1. This plan's README and part 1's Handoff.
2. `website/components/landing/feature-comparison.tsx`, for groups that open and close.
3. `website/lib/structured-data.ts`.
4. The files the Code section names.

## Known facts

- The page links only `/docs/` and `/docs/getting-started/` of all docs pages, so the others get little weight.
- Visitors look at pictures and not at text (owner, 2026-12-30): the questions are closed at first and the answers short.
- A search engine reads a closed `details` too, since its text is in the HTML.
- Google shows questions as a rich result only for a few sites, so the markup of questions is no goal (verify before adding any).
No change to the plan. Questions agree with what part 1 says of the tool, in the same plain words.

## Code

- `website/lib/landing/questions.ts`: `landingQuestions`, 7 or 8 of `{ id, question, answer, docsPath, docsLabel }`. Questions as people ask them: Is DBTableSketch free? How do I make an ER diagram from SQL? Which databases does it work with? What is DBML, and can I edit it here? Can AI design my database schema? Where are my diagrams kept? Can I host it myself? Can I export migrations? Answers of two or three sentences, from `docs/wiki/`.
- `website/components/landing/questions-section.tsx`, `QuestionsSection`: `SectionHeading` with `query="SELECT answer FROM questions;"` and a title such as `Questions about the ER diagram tool`, then a `details` with a `summary` for each, in the look of the comparison's groups, each with a link to its docs page. Between `CompareSection` and `OpenSourceSection` in `website/app/(home)/page.tsx`. What needs a server shows by the same rule as the sections about a server (WS-07.9).
- Links into the docs from the sections that have none: import, export, code mode, databases, your own AI, Docker. Words that say where the link goes, never `Learn more` alone; `arrow-link-button.tsx` has the look.
- `website/lib/structured-data.ts`: `featureList`, a few true features in the words of part 1, and `screenshot` with the addresses of two pictures. No ratings and no invented numbers.
- Tests: `website/lib/landing/questions.test.ts` (each docs page exists in `docs/wiki/`, ids once), and in `website/tests/e2e/landing-page.spec.ts` a question opens by keyboard and axe finds nothing. `07-site.md` gets the section in its table, in the right place, and WS-02.1 names it in its order.

## Steps

1. `git pull` on `feat/landing-seo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each answer agrees with the docs page that it links
- The sections about a server and their questions stay away without a shown release
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
