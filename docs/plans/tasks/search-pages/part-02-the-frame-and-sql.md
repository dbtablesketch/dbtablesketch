# Part 2: The frame, and SQL to ER diagram

## Goal

Somebody who searches for SQL to ER diagram lands on a page that shows it done and starts it with one click.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/07-site.md`, Landing page.
3. `website/app/(home)/layout.tsx` and `website/components/landing/`: the look to keep.
4. `docs/wiki/editor/import.md`.
5. `docs/wiki/editor/links-and-tools.md`: links that open a schema (`#sql=`).
6. The files the Code section names.

## Known facts

- Typed most (`~/prefetch/dbtablesketch/landing-seo/suggestions.json`): sql to er diagram (converter, generator, online free), sql to erd, generate er diagram from sql.
- Google calls pages that differ only in a name doorway pages and lowers the whole site for them. So a page exists only when it has something of its own to show.
- `website/lib/landing/dialect-examples.json` has one table in each database's own types and SQL, written by the app's core and held by a test.
No change to the plan. The app's page has sharing tags since #1581 (`apps/web/src/lib/page-sharing-tags.ts`), and the docs have a breadcrumb (`website/lib/docs/docs-trail.ts`): use the same form for the search pages.

## Code

- `website/lib/search-pages/search-pages.ts`: `SearchPage` (`id`, `path`, `title` up to 60 characters with the name of the site, `description` up to 155, `heading`, `intro`, `steps`, `example`, `questions`, `docsPages`, `related`) and `searchPages`, the list. Paths have words with hyphens and a slash at the end.
- `website/app/(search)/[searchPage]/page.tsx` with `generateStaticParams` and `dynamicParams = false`, `generateMetadata` through `pageMetadata`. Look first that no path of it meets one of the site's.
- `website/components/search-pages/search-page-view.tsx`: the heading (one h1), the intro, the button that opens the app with the example in it, the example with its diagram beside it, three steps, what is kept and what is not (true limits, from the docs), three questions in the look of the landing page's, links to the docs pages and to two related pages.
- The diagram is drawn by the components the landing page has (`schema-table-card.tsx`, `er-diagram-illustration.tsx`), from the example's data, not a screenshot of text.
- The example opens in the app by the link format of the docs; a test follows it on the built site.
- The sitemap (`sitemap-pages.ts`), the footer (a column `Tools` or the right one of today's), structured data `BreadcrumbList`, and the usage counter's list of page names (`packages/usage-analytics/src/usage-names.ts`; a page that is in no list is not counted).

## Steps

1. `git pull` on `feat/search-pages`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `/sql-to-er-diagram/` opens the app with its example as a diagram
- The site's crawl, axe and the test of the sitemap cover the page
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
