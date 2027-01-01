# Part 4: Diagrams to look at and open

## Goal

Somebody who looks for the database design of an online shop or a blog finds a finished one, reads why it is as it is, and opens it.

## Read first

1. This plan's README and part 3's Handoff.
2. `apps/web/src/lib/features/templates/`: the templates, their tables and pictures.
3. `docs/wiki/editor/links-and-tools.md`.
4. The files the Code section names.

## Known facts

- Other tools of this kind have from 60 to 150 such pages, most of them made from public projects' schemas. Ours are few and our own, so each can say something (read 2027-01-01).
- The templates' pictures are made by `bun run build:template-drawings`.

## Code

- `/examples/` lists them, and `/examples/<id>/` has for each: what it is for in two sentences, the diagram as a picture with a real alt text, its tables with one line each, three decisions in the design and why (a price kept with each order line, a unique pair, what a delete does), the SQL for PostgreSQL and MySQL as the core writes it, and Open in the app.
- Everything but the sentences comes from the template's own file, by a script or at build time, and a test compares them, so a changed template changes its page.
- In the sitemap, the footer and the breadcrumb; `related` of the search pages leads to one that fits.

## Steps

1. `git pull` on `feat/search-pages`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each page opens its diagram in the app
- The sentences about the design are true of the template's tables
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
