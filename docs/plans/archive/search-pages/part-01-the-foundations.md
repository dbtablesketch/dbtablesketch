# Part 1: The foundations

## Goal

Every page the site already has can be found and quoted for what it says.

## Read first

1. This plan's README.
2. `docs/plans/07-site.md`, Landing page and Docs.
3. `website/lib/llms/llms-text.ts` and `website/app/docs/[[...slug]]/page.tsx`.
4. The files the Code section names.

## Known facts

- Audit of the live site, 2027-01-01: 52 pages, all answer 200, each with one h1, a title, a description and a canonical address; the text is in the HTML, and the crawlers of search engines and AI tools get it. So nothing is broken.
- 29 docs titles say a word or two (`Import | DBTableSketch`, `Databases | DBTableSketch`), which names nothing that somebody searches for.
- `/llms.txt` gives addresses without the site (`/docs/editor/import/`), which a tool that only has the text cannot follow. Google says such files have no effect on its search; other tools do read them.
- Google (guides read 2027-01-01): no `keywords` tag, no keyword stuffing, no doorway pages, no need for special markup or files for AI answers; its question markup shows nothing any more. What counts is a page that is unique and useful, with a clear title and links with telling words.
- What others of this kind do (read 2027-01-01, `~/prefetch/dbtablesketch/seo-analysis/others/report.txt`; never name them in the repository): free, online, ER diagram or ERD, database schema and design tool in the title; a page each for SQL to ERD, DBML to ERD and AI; many pages with examples. Our landing page never says `ERD`, which many people type.
- Bing says that clear headings, tables and question sections help its AI answers to quote a page, and that IndexNow tells it of changes.

## Code

- The landing page says `ERD` once or twice where it reads naturally, such as `ER diagrams (ERD)` in the hero's text or the first question; add it to `searchPhrases`.
- Docs: an optional `searchTitle` in the front matter of `docs/wiki/**/*.md`, used for `<title>` and `og:title` alone; the sidebar and the h1 keep `title`. Write one for each page whose title is a word or two, up to 45 characters before ` | DBTableSketch`, in the words of somebody who searches: `Import SQL, DBML or schema.rb into a diagram`, `Laravel, AdonisJS and SQL export`, `Self-host with Docker`. Look first what else reads the front matter (`git grep frontmatter`, the app's docs search, `docs/wiki-coverage.json`). A test holds the length and that each is there once.
- `llms-text.ts`: whole addresses (`https://...`) in `/llms.txt` and `/llms-full.txt`, and at the start of `/llms.txt` in plain facts what it is, for whom, what it costs, which databases, and what it does not do.
- IndexNow: a key file in `website/public/` and `scripts/index-now.ts` with a test. After a deploy of the stable or only site, `website.yml` sends the addresses of the sitemap whose page changed; a failure there is a warning and never fails the deploy. The key is public by design.
- `lastModified` of docs pages in the sitemap from the newest commit of the file, if the build has the history; leave it out otherwise, a wrong date is worse than none.
- `07-site.md`, Landing page, Search engines: what was decided here and why, with the sources and the day they were read.

## Steps

1. `git pull` on `feat/search-pages`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each docs page has a title of its own that says what it is about
- Every address in `/llms.txt` opens as it stands there
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
