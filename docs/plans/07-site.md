# 07 - Website: landing page and docs

Status: draft (2026-11-29)

Follows the website setup of our SendMock project, with the same stack (React,
Next.js and Fumadocs; changed from Svelte on 2026-11-30, decision D16)
(`https://github.com/shibbirweb/sendmock`, its
`docs/plan/16-website-and-releases.md` Part 1, `website/`,
`scripts/build-pages-site.ts`, `scripts/build-docs-versions.ts` and
`.github/workflows/website.yml`). Where this doc says "as in SendMock", copy
that project's approach and check it again when building.

## Stack

The same stack as SendMock (D16, changed 2026-11-30 from a SvelteKit
version): React and Next.js with Fumadocs, so the landing page and docs look
and work like SendMock's. The app stays Svelte.

| Concern             | Choice                                                                                                                   | SendMock equivalent    | Notes                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------ |
| Location            | `website/` in the repo, own `package.json`, Bun                                                                          | same                   |                                                                                      |
| Framework           | Next.js static export (`output: "export"`, `trailingSlash: true`, base path from `NEXT_PUBLIC_BASE_PATH`), run on Bun    | same                   |                                                                                      |
| Docs engine         | Fumadocs (core, MDX, UI): sidebar from a `meta.json` per folder, table of contents from headings, previous / next links  | same                   |                                                                                      |
| Search              | Fumadocs static search (index built at export, searched in the browser, per version)                                     | same                   |                                                                                      |
| Code highlighting   | Shiki                                                                                                                    | Fumadocs (Shiki)       | same themes as the app's code mode                                                   |
| Styling             | Tailwind CSS v4 on Fumadocs' layout with our own blueprint theme (`website/app/global.css`, D16)                         | Fumadocs neutral theme | the app moves to the same palette with its theme work (TH-01)                        |
| Shared components   | none: `packages/ui` is the Svelte app's                                                                                  | none                   | a live mini diagram on the landing page would embed an `/app/` page                  |
| Animated components | our own: diagrams with moving relationship lines, and demos of the app                                                   | Magic UI               | landing page only, never in the docs reading area; respects `prefers-reduced-motion` |
| Icons               | Lucide (`lucide-react`)                                                                                                  | same                   |                                                                                      |
| Hosting             | GitHub Pages via Actions (`upload-pages-artifact`, `deploy-pages`)                                                       | same                   | https://dbtablesketch.com/ (#1567)                                                   |
| Diagrams in docs    | Mermaid                                                                                                                  | same                   |                                                                                      |
| Tests               | Playwright (pages, links, versioned builds), axe accessibility checks, Lighthouse budgets in a Playwright test (WS-10.3) | same                   |                                                                                      |

## Site map

| Path                                                                                                                                        | Content                                                                                                                                                                                                                                                    | When                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `/`                                                                                                                                         | Landing page                                                                                                                                                                                                                                               | first public release                                                               |
| `/docs/`                                                                                                                                    | User docs                                                                                                                                                                                                                                                  | since the first public release; they describe what works today (owner, 2026-12-25) |
| `/app/`                                                                                                                                     | The real app in static mode (works fully in the browser)                                                                                                                                                                                                   | first public release                                                               |
| `/changelog/`                                                                                                                               | What each GitHub release added, read when the site is built (`CHANGELOG.md` before the first release)                                                                                                                                                      | first public release                                                               |
| `/privacy/`                                                                                                                                 | What the usage analytics counts, its cookies and the choice (WS-11); without the IDs it says that nothing is counted                                                                                                                                       | 1.0.0                                                                              |
| `/download/`                                                                                                                                | Self-host install: Docker, binaries per OS, detected OS first                                                                                                                                                                                              | Phase 1b                                                                           |
| `/sql-to-er-diagram/`, `/dbml-editor/`, `/postgresql-er-diagram/`, `/mysql-er-diagram/`, `/ai-er-diagram/`, `/laravel-migration-generator/` | One page for one thing people search for (#1586), all listed in `website/lib/search-pages/search-pages.ts`                                                                                                                                                 | 1.0.0                                                                              |
| `/examples/`, `/examples/<template>/`                                                                                                       | The five templates of the start page as designs to read and open (#1586): picture, tables, three decisions and the SQL, written by `website/scripts/write-example-diagrams.ts` from the templates' own files; the sentences are in `website/lib/examples/` | 1.0.0                                                                              |
| `/api/`                                                                                                                                     | REST API reference made from the shown release's OpenAPI document (WS-08)                                                                                                                                                                                  | Phase 4, with the first release that has it                                        |
| `/mcp/`                                                                                                                                     | MCP tools reference made from the shown release's tool list, with the setup texts (WS-08)                                                                                                                                                                  | Phase 4, with the first release that has it                                        |
| `/agents.md`                                                                                                                                | How an agent writes a link, and uses the API and MCP once a release has them (AL-02)                                                                                                                                                                       | Phase 4                                                                            |
| `/schema-patch-contract.json`                                                                                                               | The patch format (AL-03)                                                                                                                                                                                                                                   | Phase 4                                                                            |
| `/next/...`                                                                                                                                 | Same site built from `develop` (beta docs), with a "Beta" banner                                                                                                                                                                                           | with versioning                                                                    |
| `/vX.Y/...`                                                                                                                                 | Older stable minor versions                                                                                                                                                                                                                                | with versioning                                                                    |
| `/llms.txt`, `/llms-full.txt`                                                                                                               | Docs for AI agents                                                                                                                                                                                                                                         | first public release                                                               |
| `/sitemap.xml`, `/robots.txt`                                                                                                               | Every page of the site, for search engines                                                                                                                                                                                                                 | with the landing page of 2026-12-30                                                |

The `/app/` build is the same static mode app users get anywhere, built with
the base path of its site version (`<base>/app/`). Its Help links point to
the docs of the same version.

Download page (`/download/`, WS-07, decided 2026-12-12 in the Phase 1b
criteria): the site build reads the shown release's `release-manifest.json`
and asset list (DR-05.6), so the page names only files the release has; no
page exists, and nothing links to it, until a release has a manifest. While
no stable release exists the page shows the newest pre-release, labeled
Beta, with the `beta` image tag; once a stable exists it shows the stable
with `latest`, and the beta gets `/next/download/` with versioned docs
(WS-04). Docker comes first, then the binaries grouped by OS with the
visitor's OS first, each with its SHA-256, then the Install with AI prompt.
Since 2026-12-30 (owner) Docker and the files each have a choice between
stable and beta, which says so while one of them has no release; a stable
release is shown with the newest beta after it. A closed list has the ten
newest older versions with their images. Without archives (betas until 1.0.0,
D33) the files are left out, and the prompt names Docker alone.

## Landing page

Rebuilt with the owner on 2026-12-30. It shows what works today, in pictures
more than in words, for developers. In this order:

| Section                                   | Shows                                                                                                                 |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Hero                                      | One diagram as canvas, code or both, with Open the app and Self-host                                                  |
| An ER diagram editor for the whole schema | Real screenshots in a slideshow, for Browser and for Self-Hosted: what only a server has first, then what both have   |
| Use it online, or self-host it            | The two editions side by side, both free                                                                              |
| SQL to ER diagram, and back to SQL        | The formats import reads and export writes                                                                            |
| Draw the diagram, or write it in DBML     | A demo of canvas and DBML following each other. It loops without a visible end: the table is deleted, and drawn again |
| Design your database schema with AI       | Ask, paste, review and apply, step by step                                                                            |
| Present your ER diagram, live             | A demo of presentation mode                                                                                           |
| PostgreSQL and MySQL ER diagrams          | One table as each of the five databases has it, with the SQL the app exports                                          |
| A free database design tool               | Six cards with a small picture each                                                                                   |
| Design databases together, self-hosted    | A demo of two people on one diagram, and the Docker command or Compose file                                           |
| Every feature, side by side               | All features of both editions, in groups that open and close, the basics open at first                                |
| Questions about the ER diagram tool       | Seven questions, and an eighth about a server, closed at first, each with a short answer and its docs page            |
| Free and open source, every feature       | License, price and limits, and how to support the project once there is an address                                    |

- **Names:** Browser is the app on this site, Self-Hosted a server of one's
  own. Self-Hosted sections show only while a release has a Docker image
  (WS-07.9).
- **Nothing written twice by hand:** the formats, databases and the SQL
  examples come from the app's own lists or code, or a test compares them.
  The list of all features (`website/lib/landing/feature-comparison.ts`) is
  kept by hand, in the pull request that changes a feature (`AGENTS.md`). What
  no release has yet says Next release under Self-Hosted.
- **One design:** buttons, switches, chips and badges come from
  `website/components/control-styles.ts`. Blue is the site and Browser, green
  is Self-Hosted.
- **Screenshots** are real, in light and dark, of the Online shop template with
  each line in the color of its table. Retake them when the editor's look
  changes.
- **Demos** are drawn by the page, with a small script. They play while they
  are in view, can be paused, and stand still under reduced motion. Cards do
  not move on hover. The page loads nothing from other sites.
- **Support:** the block in the last section, the link in the footer and the
  Sponsor button in the app's Help > About lead to `/sponsor/` (owner,
  2027-01-02). The page says what sponsors pay for and how to help without
  money. Its button comes from the repository variable `SUPPORT_ADDRESS` (an
  `https:` address, read by the next deploy); without it the page
  leads to the owner's LinkedIn page (owner, 2027-01-02). Sponsors who want to be named
  are on that page and in `README.md`, with a link and a logo if they like (owner,
  2027-01-02; `website/lib/sponsors/sponsors.ts`). No feature is for sponsors alone.
- **Left out:** a quick start and a section of numbers (owner, 2026-12-30), and
  logos of databases. A comparison with other tools, if added, uses accurate
  sourced facts and no logos or branding.
- **Search engines:** each page has a title, a description and one canonical
  address (`website/lib/page-metadata.ts`), and the landing page describes the
  app in structured data. Its title, headings and texts use the words people
  search for; `website/lib/landing/search-phrases.ts` lists them, and a test
  finds each one on the page. The domain is one line in
  `website/lib/site-address.ts`. The site is at the root of its own domain, so
  crawlers read its `robots.txt`, which names the sitemap.

### Search engines

Decided on 2027-01-01 (#1586), after an audit of the live site: 52 pages, all of
them answer, each with one h1, a title, a description and one address, and the text
is in the HTML. Nothing was broken, but few titles said what people look for.

- **Docs titles:** each page in `docs/wiki/` has a `searchTitle` in its front matter,
  used for `<title>` and shared links alone. The sidebar and the h1 keep the short
  `title`. It has at most 45 characters, since the site's name follows it, and is
  there once (`website/lib/docs/search-titles.test.ts`). A new page gets one too.
- **ERD:** the landing page says it in the hero and in one question, since many
  people type it. No list of such words: Google calls that keyword stuffing.
- **`/llms.txt`, `/llms-full.txt`:** whole addresses, also in the links of the docs'
  text, since a tool may have the text alone. `/llms.txt` begins with plain facts:
  what it is, for whom, what it costs, which databases, what it does not do. Google
  says that such files have no effect on its search; other tools read them.
- **IndexNow:** a deploy tells Bing and others which pages changed
  (`scripts/index-now.ts`). Before the deploy `website.yml` compares the text of each
  built page in the sitemap with the live one, and sends the changed addresses once
  the new site answers. A failure is a warning. The key is public by design: its file
  in `website/public/` shows that the sender owns the site. Google does not take part.
- **Dates in the sitemap:** a docs page has the day of its file's newest commit, and
  none without the whole history. A wrong day is worse than none.
- **Left out:** a `keywords` tag and markup for questions, which Google does not use
  (any more), and pages that differ only in a name, which it counts as spam.

Sources (read 2027-01-01):
[Google's starter guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide),
[title links](https://developers.google.com/search/docs/appearance/title-link),
[AI features of Google Search](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide),
[spam policies](https://developers.google.com/search/docs/essentials/spam-policies),
[IndexNow](https://www.indexnow.org/documentation) and
[llms.txt](https://llmstxt.org/).

### Search pages and examples

Six pages for six searches, and the five templates as examples (#1586). Each is
useful to somebody who never opens the app.

- **What each has:** an example with its diagram, a way to open it in the app, three
  steps, what comes through and what does not, and three questions with their docs
  page. The AI page also has the app's own prompt to copy, and the Laravel page the
  migration the app writes for its example.
- **Nothing that can go stale unseen:** unit tests read each example with the app's
  core and compare the diagram, the import's messages, the prompt and the migration.
  No sentence stands on two of the pages.
- **The AI is the visitor's own chat**, and its page says so. The pages say nothing
  about a server, since a build without a release has none (WS-07.9).
- **Links:** the footer, the sitemap and `/llms.txt` list them by themselves. A section
  of the landing page leads to the page of its subject.
- **When a new page is worth it:** people search for it by a name of its own (Search
  Console or the suggestions of a search engine show it), the app does it today, and
  there is an example, steps and limits that no other page has. Otherwise a question on
  a page that exists, or a docs page, is enough. Two pages for one search take each
  other's place, so the landing page keeps "online database diagram", and SQLite,
  MariaDB and SQL Server have no page until people look for one.
- **After some weeks:** read in Search Console which of them are found and for what. A
  page that nobody finds is made better or taken away, with a redirect.
- **To add one:** a file in `website/lib/search-pages/pages/`, its entry and id in
  `search-pages.ts`, and a name in `packages/usage-analytics/src/usage-names.ts`.

## Reference pages

`/api/` and `/mcp/` (WS-08, D31) are made at build time from
`openapi-v1.json` and `mcp-tools.json`, assets of the release `/download/`
shows, not from the files on `develop`. So a page exists only once people can
run what it describes, and until then nothing links to it or names it. They
describe one's own server: this site has neither API nor MCP. No page sends a
request.

`website/lib/reference/reference-pages.ts` alone says which of the two the site
has, each by its own file. The footer, the docs' sidebar, `/sitemap.xml`,
`/llms.txt` and `/agents.md` ask it, so a page and the links to it come and go
together. The links are plain ones: a Next link would load the whole page of
the API, about 700 kB, from every page that links it. Every heading is a link
to itself.

## Docs content

- Source of truth: user docs live as plain Markdown in `docs/wiki/` (reads
  well on GitHub too) and are copied into `website/content/docs/` by a
  sync script before `dev` and `build` (the copy is generated, not
  committed), as in SendMock
- Planning docs (`docs/plans/`) are not published on the website
- Generated pages, checked in CI so docs never drift from code: keyboard
  shortcuts, data types per database, supported DBML syntax, validation
  rules, configuration (environment variables), REST API and MCP reference
- Screenshots and short clips are generated from the real app with
  Playwright, so they stay current

Docs sections

1. Getting started: what DBTableSketch is, static mode vs server mode, first
   diagram in the browser, self-host in 5 minutes
2. Using the editor: canvas, code mode (DBML), import (with dump commands
   per database), export, saving (browser, file, autosave, version history),
   large diagrams and the memory panel, keyboard shortcuts
3. Working with a team (server mode): accounts, teams, roles, groups,
   guests, sharing and embeds, real-time, discussions, proposals, AI setup
4. Self-hosting: Docker, binaries, configuration, SQLite or PostgreSQL,
   SMTP, SSO, reverse proxy and HTTPS, backups and upgrades, deploying your
   own static mode on GitHub Pages
5. Reference: diagram file format, data types, REST API, MCP tools,
   validation rules
6. Contributing: dev setup (Rust, Bun, WASM toolchain), architecture, coding
   standards, tests, license
7. Changelog

Folder and sidebar layout (WS-03.2, 2026-11-30). Each section is a folder
in `docs/wiki/` with its own `meta.json` (`title` and `pages` in sidebar
order); the root `meta.json` lists the Getting started pages, then the
section folders, then a `[Changelog](/changelog)` link. A folder is added
with its first page, so the sidebar never shows an empty section. Every page
must be listed in a `meta.json`: a unit test fails for a page the sidebar
would miss, and Playwright checks the sidebar, table of contents and
previous / next links against these files.

| Section             | Folder              | Pages (file names)                                                                                                                                                                                                                                                                                                 |
| ------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Getting started     | `docs/wiki/` (root) | `index.md` (Introduction), `getting-started.md`                                                                                                                                                                                                                                                                    |
| Using the editor    | `editor/`           | `canvas.md`, `tables.md`, `columns.md`, `indexes.md`, `relationships.md`, `selecting-and-editing.md`, `groups-and-notes.md`, `databases.md`, `issues.md`, `code-mode.md`, `docs-view.md`, `saving.md`, `versions.md`, `import.md`, `export.md`, `links-and-tools.md`, `large-diagrams.md`, `keyboard-shortcuts.md` |
| Sharing             | `sharing/`          | `public-link.md`, `embeds.md`, `snapshot-links.md`                                                                                                                                                                                                                                                                 |
| Self-hosting        | `self-hosting/`     | `docker.md`, `binaries.md`, `configuration.md`, `https-and-proxy.md`, `database.md`, `backup-and-upgrade.md`, `accounts-and-settings.md` (owner, 2026-12-12: no GitHub Pages guide)                                                                                                                                |
| Working with a team | `teams/`            | server mode pages, later phases                                                                                                                                                                                                                                                                                    |
| Reference           | `reference/`        | `dbml.md`, `file-format.md`; later `data-types.md`. The REST API and MCP references are pages of their own (`/api/`, `/mcp/`)                                                                                                                                                                                      |
| Contributing        | `contributing/`     | `dev-setup.md`, `architecture.md`, later phases                                                                                                                                                                                                                                                                    |

The pages were written by the plan `user-docs` (2026-12-25). A docs task
brings them up to date after a milestone and adds a new page to its folder's
`meta.json` (Rules, below). Unit tests in `website/lib/docs/` compare three
pages with the source: the keyboard shortcuts, the server's settings, and the
file format with its example.

## Install with AI

As in SendMock: the Download and Getting started pages carry one copyable
prompt that lets an AI coding agent self-host DBTableSketch for the user.
The agent checks the computer (OS, CPU, Docker), asks Docker or binary and
recommends one, uses only the official commands listed in the prompt, shows
each command and waits for approval, starts the server, checks it works and
reports the URL, and changes nothing else. `/llms.txt` lists every docs page
so an agent given only the site address can find its way.

`/agents.md` (AL-02) is for an agent that wants to hand somebody a diagram: how
to write each kind of link, with an example. `website/lib/agents/agents-text.ts`
makes it from `packages/core-protocol/src/link-prompts/`, which the app's
prompts for a chat (AL-01) and its own reader of links use too. `/llms.txt`
links it and the patch contract. While the site has a reference page,
`/agents.md` has a part on the API or MCP that leads to it.

The prompt comes with the Docker image in Phase 1b (WS-05.2). Its first
version published a copy of static mode on GitHub Pages; the owner removed
that guide and the prompt from the docs on 2026-12-12 (Self-host means the
Docker image with every feature, on the user's own machine or server).

## Versioned builds

As in SendMock:

| Path                            | Built from                     | Banner                                                  |
| ------------------------------- | ------------------------------ | ------------------------------------------------------- |
| `/`                             | newest stable tag              | none                                                    |
| `/next/`                        | `develop`                      | "Beta", with a link to the same page of the stable site |
| `/vX.Y/`                        | newest tag of each older minor | "Older release" with a link to latest                   |
| `/` before the first stable tag | `develop`                      | "Preview"                                               |

- WS-04 (Phase 4b, D33) builds `/` and, once a stable tag exists, `/next/`; the
  older minors at `/vX.Y/` come later. `/api/` and `/mcp/` exist only at the root
- Each version's website build is told its channel (`SITE_CHANNEL`), the docs
  pages the other version has (`SITE_OTHER_DOCS_PAGES`) and, for a tag, its name
  (`SITE_CONTENT_TAG`), which the docs' links to files on GitHub use. The Beta
  banner leads to the stable site's first page when that site lacks the page.
  Without a stable tag none of them is set
- `/next/download/` shows the newest beta with the stable release beside it, and
  the stable release while no beta is newer
- The version list comes from git tags through one unit-tested function
- The website's code is always today's, so an older version gets the current
  look and switcher; `SITE_CONTENT_ROOT` names the checkout its content comes
  from (docs, changelog, patch contract), a temporary `git worktree` of the
  tag. Only the app is built inside that worktree, with the tag's own packages.
  Nothing of a tag is patched: when it cannot be built, the build fails and
  names it, and the site that is up stays up
- Each version has its own search index and its own `/app/` build
- The app of a tag is built with the packages, Rust and `wasm-bindgen` the tag
  pins (`scripts/build-tagged-app.ts`) and kept in CI's cache by the tag's
  commit and the build's settings, since it never changes
- Each app has a web app manifest and a service worker of its own, with its path
  in the cache's name (PG-18); the website's pages have neither. The repository
  variable `OFFLINE_APP=false` builds both apps with a worker that removes itself
  (`08-releases.md`, Taking the service worker back), and is part of the name a
  tag's app is kept under
- The apps are on one origin, so the beta at `/next/app/` puts `next-` in front
  of every name it keeps something under in the browser
  (`apps/web/src/lib/storage/storage-names.ts`), and a diagram goes from one app
  to the other as a file or through the system clipboard
- The site's root `404.html` is the only one Pages serves, so it redirects
  any path under a version's `/app/` to that app with the rest of the path
  in `?route=` (deep links into the app, `11-ui-architecture.md`)
- Search engines find the stable site alone: every page under `/next/` and its app
  has a `noindex` element (`website/app/layout.tsx`, `apps/web/src/lib/page-robots.ts`),
  `/next/` has no sitemap and no `robots.txt`, and `/sitemap.xml` and `/llms.txt`
  name the root's pages. Nothing at the root leads to `/next/` but the docs' switch
- The switch at the top of the docs' sidebar (Stable, Beta) keeps the page and the
  heading in its address, or goes to the first docs page when the other version
  lacks the page. Without a stable tag there is none
- An app's Help leads to the docs of its own version (`siteAddressFor` in
  `apps/web/src/lib/site-address.ts`): a static app to those of the site it is on,
  a server to `/docs/` for a stable release and every beta up to 1.0.0, and to
  `/next/docs/` for the betas after it
- Every deploy rebuilds every version; Playwright tests the versioned output
  under the Pages base path before upload. A second site from a fixture
  repository with a stable tag (`website/scripts/build-versioned-fixture-site.ts`)
  shows both versions before a real stable release exists
- The website's tests that compare the site with `develop` (docs, patch contract,
  app) run on the part built from it, the whole site before the first stable tag
  and `/next/` after it (`website/tests/e2e/checkout-site.ts`), so a change on
  `develop` never fails for what the older tag has. `both-versions.spec.ts` tests
  both versions, on the deployed site too, once it has two

## Deploys

- `website.yml` builds and deploys when `develop` changes the website,
  docs, app or changelog, when a release is published, when `release.yml`
  has uploaded a release's assets (so `/download/` shows them, WS-07.6),
  or by hand
- Pull requests build and test the site without deploying
- A stable release needs no step by hand: `release.yml` starts `website.yml` on
  `develop`, which finds the new tag, and the job `website live` then tests both
  versions
- One-time setup: Settings > Pages > Source: GitHub Actions; allow
  `develop`, `main` and `v*` tags in the `github-pages` environment

## Usage analytics

The website and its app count their use with Google Analytics, loaded by Google
Tag Manager, once the visitor agrees (WS-11, D41). What is handed over is in
`packages/usage-analytics/src/usage-names.ts`; the container that passes it on is
`website/analytics/tag-manager-container.json`, and
`scripts/tag-manager-container.test.ts` checks it.

How the container works:

- It reads the seven values that we hand over and nothing else of the page
- "Count a page" sends `page_view`, "Count an action" sends `action_counted`. Each
  runs "Google tag" first, with `update` on, as Google's guide for single-page
  applications does. So the configuration has the address, title and referrer of the
  page that was counted last, and the events that Google sends by itself
  (`session_start`, `first_visit`, `user_engagement`) take them from there
- The address, title and referrer have defaults (the home page). Without a value
  Google's tag takes the browser's own, which in the app are a diagram's id and name
- Where there is no other site to name, the referrer is our home page and never
  empty: whether Tag Manager passes an empty value on is not documented (verify)
- All three tags wait for the consent to `analytics_storage`

Tag Manager imported the file without an error (owner, 2027-01-01). Its form follows
published exports of 2024 and the API's reference. What Google receives was read on
the live site the same day: our page views and actions come as they should, but
Google's tag sent a `page_view` of its own before them, with the browser's own address
and title (#1582). The container's `send_page_view` comes too late for it. So our page
gives the home page's address and name as defaults, and turns that page view off, with
a `set` before the container is loaded (`load-container.ts`).

### Steps for the owner

Once, in this order. The names are those of Google's help pages in January 2027.

Google Analytics (`analytics.google.com`):

1. Click Admin, then Data streams under Data collection and modification.
2. Click the stream of the website.
3. Turn the switch Enhanced measurement off. It would send addresses as the browser
   has them.
4. Go back to Admin and click Data collection, in the same group.
5. Leave Google signals data collection off, and user-provided data collection too.
6. Go back to Admin and click Custom definitions under Data display.
7. Click Create custom dimension.
8. Dimension name `Action`, scope Event, event parameter `action_name`, then Save.
9. The same again: `Action kind` with `action_kind`.
10. The same again: `Site version` with `site_version`.

Google Tag Manager (`tagmanager.google.com`):

11. Open the container of the website and click Admin.
12. Click Import Container.
13. Click Choose container file and select
    `website/analytics/tag-manager-container.json` of this repository.
14. Under Choose workspace click Existing and select Default Workspace.
15. Select Overwrite. The container then has our three tags and nothing else.
16. The preview says 3 tags, 2 triggers and 7 variables. Click Confirm.
17. Click Submit, then Publish. Nobody is counted yet: the site has no IDs.

GitHub (this repository):

18. Open Settings, then Secrets and variables, then Actions, then the tab Variables.
19. Set `GOOGLE_TAG_MANAGER_ID` to the container's ID (`GTM-...`).
20. Set `GOOGLE_ANALYTICS_ID` to the stream's measurement ID (`G-...`).
21. Open Actions, then Website, click Run workflow and choose `develop`.

To see that it works:

22. In Tag Manager click Preview, enter the website's address and click Connect.
23. In the window that opens click Accept. Tag Assistant lists `page_counted`, with
    Google tag and Count a page under Tags Fired.
24. Open the app there, make a diagram and look at `action_counted` in the same way.
25. In Google Analytics open Reports, then Realtime: your visit is there, with
    `page_view` and `action_counted`. The custom dimensions take a day or two.

Who should have access: the owner alone, as administrator of both. Whoever may
publish the container can put any script on the website. Give somebody who only reads
the numbers the role Viewer in Google Analytics, and nothing in Tag Manager. Turn
2-step verification on for the Google account.

After a change of the container's file, steps 11 to 17 again. Change nothing in Tag
Manager by hand, or the file and its test no longer say what is sent.

### The check of the real requests

By hand, after the steps above and after each change of the container:

```
cd apps/web && nvm use
ANALYTICS_SITE_URL=https://dbtablesketch.com/ bun run check:live-analytics
```

It opens the site, accepts, works on a diagram of made-up words and prints every
request to Google with its address, title and referrer. It fails on those words, on
the diagram's id, on an address, title or referrer that is not from our lists, and on
a request for advertising (`apps/web/tests/live-analytics/`,
`scripts/analytics-requests.ts`). For the beta beside a stable release give the
address with `next/`. Each run counts as a visit, and no CI job runs it.

Sources (read 2027-01-01):
[fields of Google Analytics](https://developers.google.com/analytics/devguides/collection/ga4/reference/config),
[single-page applications with Tag Manager](https://developers.google.com/analytics/devguides/collection/ga4/measure-spa-gtm),
[import of a container](https://support.google.com/tagmanager/answer/6106997),
[custom dimensions](https://support.google.com/analytics/answer/14239696),
[Google signals](https://support.google.com/analytics/answer/9445345), and the public
script `googletagmanager.com/gtag/js`, which takes the browser's value where one is
missing.

## Rules

- User docs describe what works today (owner, 2026-12-25; before, they waited
  for 1.0.0). Feature pull requests leave `docs/wiki/` as it is, and a docs
  task brings it up to date after a milestone
- Animations only on the landing page, all respecting reduced motion
- No tracking and no cookies, apart from the usage analytics after the visitor
  agrees (WS-11, Usage analytics above). The live site's host also adds
  Cloudflare Web Analytics, which the owner keeps on (2026-12-16)
- Dark and light mode, matching the app
- Accessible (axe checks in CI), Lighthouse budgets in CI
- One link preview picture for every page (`website/public/social-preview.png`)
