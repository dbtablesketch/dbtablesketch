# Part 1: The words

## Goal

Somebody who searches for an ER diagram tool, SQL to ER diagram or a DBML editor finds these words where search engines look: the title, the description, the headings and the first sentences.

## Read first

1. This plan's README.
2. `docs/plans/07-site.md`, Landing page.
3. `~/prefetch/dbtablesketch/landing-seo/suggestions.json`: what people type, from a search engine's suggestions, read 2027-01-01.
4. The files the Code section names.

## Known facts

- Most typed, and true of the tool today: er diagram tool (free, online, open source, for postgresql), database diagram tool, database design tool (open source), database schema designer, database schema visualizer, sql to er diagram (converter, generator, online free), postgresql, mysql, mariadb, sqlite and sql server er diagram, dbml editor, dbml viewer, dbml to sql, sql to dbml, ai er diagram, laravel migration generator, schema.rb to diagram, data dictionary generator, database documentation.
- Today's headings are mostly slogans (`See it at work`, `Draw it or write it`, `What you can do today`). The title is `DBTableSketch: open source ER diagram tool for databases`.
- The title and the description are also those of the structured data, the link previews and `website/lib/page-metadata.test.ts` (60 and 160 characters at most).
- The name of another product is never a keyword here (AGENTS.md).

## Code

- `website/lib/page-metadata.ts`: `siteTitle` = `Free, Open Source ER Diagram Tool | DBTableSketch`; `siteDescription` names ER diagram, database schema, SQL, DBML, free and no account, at most 160 characters. The name of the site stays in `og:site_name`.
- The h2 of each section, through the `title` of `SectionHeading`; the line of SQL above each stays. Take these, or a better one with the same phrase:

| File in `website/components/landing/` | Title |
|---|---|
| `showcase-section.tsx` | An ER diagram editor for the whole schema |
| `editions-section.tsx` | Use it online, or self-host it |
| `how-it-works-section.tsx` | SQL to ER diagram, and back to SQL |
| `two-ways-section.tsx` | Draw the diagram, or write it in DBML |
| `ai-section.tsx` | Design your database schema with AI |
| `presentation-section.tsx` | Present your ER diagram, live |
| `works-with-section.tsx` | ER diagrams for PostgreSQL, MySQL and more |
| `features-section.tsx` | A database design tool, free and without an account |
| `work-together-section.tsx` | Design databases together, on your own server |
| `compare-section.tsx` | stays |
| `open-source-section.tsx` | Free and open source, every feature |

- `hero-section.tsx`: the h1 stays, the owner chose it. Its paragraph begins with what the tool is: a free, open source ER diagram tool and database schema designer.
- The description of each section: its first sentence says in plain words what one can do there, with the phrase of that section once. Name all five databases in the text of `works-with-section.tsx`, and Laravel, AdonisJS and Rails where the formats are.
- `website/lib/landing/search-phrases.ts`: `searchPhrases`, a list of `{ phrase, where }` with `where` one of `title`, `heading`, `text`. New test in `website/tests/e2e/search-engines.spec.ts`: `the landing page says what it is in the words people search for`; it reads the page's title, h1 to h3 and text as a crawler gets them (the HTML without scripts) and finds each phrase where it belongs.
- Change the headings in the tables of `docs/plans/07-site.md`, Landing page, and what tests or other files name them (`git grep` each old title).
- `CHANGELOG.md` needs no line: the app does not change.

## Steps

1. `git pull` on `feat/landing-seo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each phrase of `searchPhrases` is on the page where the list says
- No section says a phrase twice only to have it there: read the page aloud once
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every statement is true of the app today (`docs/wiki/`).
- Tick this part in README Status and rewrite README Handoff.
