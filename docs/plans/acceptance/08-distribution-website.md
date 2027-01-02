# Acceptance: Distribution and website (DR, WS)

Plan: [08-releases.md](../08-releases.md), [07-site.md](../07-site.md),
[12-phase-0.md](../12-phase-0.md). Rules: [README.md](README.md).

## DR-01 Repository setup

Phase 0.

- [x] DR-01.1 `develop` is the default branch and `main` exists; `LICENSE` (Apache-2.0), `README.md`, `CHANGELOG.md`, `AGENTS.md` and the community files in `.github/` are present. (#324)
- [x] DR-01.2 The issue forms, discussion forms and `dependabot.yml` pass a schema check in CI, and the pull request template exists. (#314)
- [x] DR-01.3 Rulesets on `develop` and `main` require a pull request, every check and code scanning results, and block force pushes and deletion; `scripts/ci/repo-settings.test.ts` checks them, and the default branch and `main` (DR-01.1), through the GitHub API. (#324)
- [x] DR-01.4 Pull requests into `develop` and `main` can only be merged with a merge commit (squash and rebase merging are off), so branch commits are kept, and the merge commit message is the pull request title. Checked by the same settings test. (#367)

## DR-02 CI with gate jobs

Phase 0.

- [x] DR-02.1 Every job in `ci.yml` reports on every pull request, as a fast no-op when its area did not change. (#314)
- [x] DR-02.2 The `passed` gate job fails when any other job fails. (#314)
- [x] DR-02.3 `scripts/ci/workflow-gates.test.ts` fails for a workflow with a path-filtered trigger, a missing gate, or a job its gate does not wait for. (#314)
- [x] DR-02.4 Rust jobs run on Linux, macOS and Windows (macOS and Windows only on `main`, before a stable release, since 2026-12-29); clippy warnings fail the build. (#314)
- [x] DR-02.5 The `pr` job fails when a pull request title or any of its commit messages does not follow the commit format, or when a commit message, the title or the description carries a co-author trailer or AI attribution. (#314)
- [x] DR-02.6 The license check fails when an installed JavaScript package has a license outside the allow list of licenses that fit Apache-2.0 and is not listed as an exception with a reason. (#314)

## DR-03 Version script and changelog

Phase 0.

- [x] DR-03.1 `bun scripts/version.ts check` fails when any version copy differs from the workspace version. (#315)
- [x] DR-03.2 `next` follows every row of the bump table in `08-releases.md` and its edge cases (no tag yet; `beta` refused with no `feat:` or `fix:` since the last tag), one unit test each. (#315)
- [x] DR-03.3 `changelog` refuses a beta while `[Unreleased]` is empty and, for a stable, turns it into a dated section with a new empty `[Unreleased]` above. (#315)
- [x] DR-03.4 `notes` prints `[Unreleased]` or a given version's section exactly as written. (#315)

## DR-04 Release workflows

Phase 1 (first beta).

- [x] DR-04.1 Prepare release with `bump: minor` on `develop` opens `chore:[REL-N] release 0.1.0-beta.1` with the `[Unreleased]` section as its description (an AI service it names is "a hosted AI service" there), or a line that says where to read it when it is too long for one; `dry_run` only prints the version and notes. (#598)
- [x] DR-04.2 Merging that pull request publishes a GitHub pre-release `v0.1.0-beta.1` whose body is the `[Unreleased]` section word for word. (#976)
- [x] DR-04.3 The stable promote and stable publish workflows exist and are tested with a dry run (no stable is published in Phase 1). (#598)
- [x] DR-04.4 Releases are refused while CI is red or a code scanning alert is open. (#598)
- [x] DR-04.5 Only a push to this repository publishes: Publish beta, Promote stable and Publish stable ask for it before they check anything out, and any other run ends without doing anything. By hand they stay a dry run. (#1617)

## DR-05 Release build

Phase 1b. Plan: [08-releases.md](../08-releases.md#workflows) (`release.yml`) and [What each channel publishes](../08-releases.md#what-each-channel-publishes). The Docker image itself is SV-02; this feature builds, checks and publishes the release around it.

- [x] DR-05.1 `release.yml` builds the server in release mode with the app embedded (`PUBLIC_APP_MODE=server`) for five targets, `x86_64-unknown-linux-musl`, `aarch64-unknown-linux-musl`, `x86_64-apple-darwin`, `aarch64-apple-darwin` and `x86_64-pc-windows-msvc`, each packed as `dbtablesketch-<version>-<target>.tar.gz` (`.zip` for Windows) holding the binary, `LICENSE` and `README.md`; the target list and the file names come from one script whose unit tests cover every target for a beta and a stable version. (#790)
- [x] DR-05.2 Each archive is unpacked and smoke-tested on a runner of its own OS and architecture before anything is published: with an empty data folder the binary starts, `/api/health` answers 200 within 30 seconds, `/` answers the app's HTML and one of its hashed script files answers 200; the Linux binaries also pass a check that they are statically linked. (#790)
- [x] DR-05.3 The version must match the tag: the workflow stops before building when the tag's version differs from the version in the repository files (`scripts/version.ts`), and a smoke test fails when `dbtablesketch --version` prints anything but the tag's version. (#790)
- [x] DR-05.4 A `SHA256SUMS` asset holds one `<sha256>  <file name>` line for every other asset, in the format `sha256sum -c` reads; after the upload a verify job downloads every asset from the release and `sha256sum -c SHA256SUMS` passes. (#790)
- [x] DR-05.5 Every archive and the Docker image carry a GitHub build provenance attestation, and the verify job's `gh attestation verify` passes for one archive and for the image. (#790)
- [x] DR-05.6 A `release-manifest.json` asset, written by DR-05.1's script and checked against its JSON schema, lists the version, the channel (`beta` or `stable`), the release date, the Docker image with its channel tag, and each archive's target, OS, architecture, file name, size and SHA-256; the verify job checks that every file it names is in the release with that size and the hash `SHA256SUMS` gives. Since 2026-12-29 a beta comes as the Docker image alone and its manifest names no archive; a run by hand for its tag adds them, and a stable release has all five. (#790)
- [x] DR-05.7 Publish beta calls `release.yml` for its new pre-release and Publish stable for its new release; the run attaches the archives, `SHA256SUMS` and `release-manifest.json` to that release and pushes the image tags of SV-02.2, all built from the tag's commit. (#790)
- [x] DR-05.8 Nothing is published from a failed build: the upload and image push jobs need every build and smoke test job (a workflow test reads `release.yml`), and a run by hand for an existing tag rebuilds and replaces the assets of the same names without creating another release. (#790)
- [x] DR-05.9 Pull requests that change `release.yml` or its scripts run it as a dry run that builds both images (since 2026-12-29; only a stable release, and a run by hand, build and smoke-test the five targets) and publishes nothing (no upload, no registry login; a workflow test checks that only the publish jobs log in). (#790)

Later: code signing and macOS notarization, decided with the extra install channels (Homebrew, Scoop, `.deb`, `.rpm`) before 1.0 (`08-releases.md`, What each channel publishes).

## DR-08 First stable release

Phase 4b. Plan: [08-releases.md](../08-releases.md#before-100) (Before 1.0.0), decision: [D33](../04-decisions.md#d33-before-the-stable-release) (The release). What 1.0.0 has to prove beyond its features. The checks run in CI on a dry run, so they pass before anything is published, and stay for every later stable release.

- [x] DR-08.1 A server of every release published so far is upgraded: a job reads the list of releases from GitHub, so none is forgotten, starts each one's Linux server, from its archive or, since 2026-12-29, from its image when it has none, with an account, a session, settings, diagrams and versions made through its own API, then starts the new binary on the same data. The session still works, and every document, version and setting reads as before, on SQLite and on PostgreSQL. (#1300)
- [x] DR-08.2 The backup page works as written: a job takes the commands out of `docs/wiki/self-hosting/backup-and-upgrade.md`, backs up a server, changes and deletes diagrams, restores, and finds the server as it was, for SQLite in Docker and for PostgreSQL with Compose; then it follows Going back to the release before. (#1300)
- [x] DR-08.3 A `.dbts.json` saved by every release opens with the same tables, columns, relationships, notes and places: the repository has one file for each release, and a test fails when a published release has none. Prepare release adds the file of the version it makes, so `develop` does not fail after a release. (#1300)
- [x] DR-08.4 Prepare release refuses `stable` while a feature of Phase 0 to Phase 4b is neither Accepted nor Dropped, and names those features (a unit test, and a dry run). (#1555)
- [x] DR-08.5 Publish stable refuses a commit on which the Rust tests did not run on macOS and on Windows and pass, and `release.yml` a stable without the macOS and Windows archives (DR-05.6); without a free Mac the release waits (workflow tests). (#1555)
- [x] DR-08.6 No build of the Pages site and no released binary has the design preview any more: `/d/online-shop` is an unknown diagram in `/app/`, `/next/app/` and the server's app, none of its code is in the files, and no page of the docs names it. `bun run dev` keeps it. (#1555)
- [x] DR-08.7 Every feature that depends on the database of a diagram has a passing test on each of the five databases that has the feature: [engine-coverage.md](../engine-coverage.md) has a row for each, a script holds it to the test files, and every type, default and kind of index of each catalog runs on its real database in CI. (#1602)
- [x] DR-08.8 Every browser test of the app passes on Windows and on macOS, where the browser says its own system and the tests press its own keys; on Windows the tests of files and of the installed app pass in Edge too. They pass in Firefox and in WebKit, the engine of Safari, as well, but for those of what only Chromium has, each named with its reason. One workflow runs them all on one build of the app, started by hand and for a stable release, and lists what failed and what was skipped on each system. (#1608)
- [x] DR-08.9 The server's file works on each system: the commands that the docs give for a server without Docker (check, unpack, start, stop with Ctrl+C, copy and restore the data folder, a new password, a settings file) run as they are written, with the file of every target on its own system, and the server's browser tests pass against the file for Windows, macOS and Linux, but for those of the design preview, which no published server has, and of a sign-in provider that only runs in a Linux container. The image for ARM passes what the one for Intel and AMD passes, and a server moves from its file to Docker and back as the docs say. (#1608)
- [x] DR-08.10 Publish stable refuses a commit on which CI, Platforms (DR-08.8) and Platforms server (DR-08.9) have not all run and passed, and says for each what to do: start it, wait for it, or run its failed jobs again. All three start on a push to `main`, and each of them starts Publish stable when it ends, so the release goes on by itself after a wait for a Mac or after another try, with no new commit (unit and workflow tests). (#1608)

## DR-06 Acceptance check

Phase 0.

- [x] DR-06.1 `bun scripts/acceptance.ts` reports, per feature, which criteria have tests, and with `--reports` which of those passed in the CI run (from the test jobs' JUnit reports). (#317)
- [x] DR-06.2 It fails when an `Accepted` feature has a criterion without a passing test, a test names an unknown ID, or the README status line or status table (features, phases, criteria counts) disagrees with the files. (#317)

## DR-07 Roadmap sync

Phase 0.

- [x] DR-07.1 CI builds the roadmap from the plan docs (`bun scripts/roadmap/plan.ts --check`) and fails on a duplicate feature ID or key, an ID without an area, or a feature that is in no phase and not listed under "Not building". (#318)
- [x] DR-07.2 Unit tests cover feature parsing, phase ranges and short titles. (#318)
- [x] DR-07.3 Running `sync.ts` twice in a row against a fake `gh` changes nothing the second time. (#318)
- [x] DR-07.4 Board Status follows the acceptance status table: Not started (or no row) is Todo, In progress is In Progress, Accepted is Done, Dropped is left as it is and not added; a feature's Status changed by hand is put back by the next sync, a task issue keeps its own Status until it is closed, which is Done, and a second run changes nothing. (#360, reworded with #1619)
- [x] DR-07.5 The board belongs to the organization, is public and linked to the repository, and its texts, views and status update are those of `scripts/roadmap/board.ts`. It has the features, every open issue and what people reported, and never an issue with the label `part`. (#1619)

## WS-01 Website skeleton and Pages deploy

Phase 0.

- [x] WS-01.1 `website.yml` deploys the landing page at the root of `https://dbtablesketch.com`, docs at `/docs/` and the app at `/app/`; Playwright checks all three. (#322, #1567)
- [x] WS-01.2 Pull requests build and test the site without deploying. (#321)
- [x] WS-01.3 Reloading a deep app link (`/app/d/<id>`, with or without a `#` part) opens the app at that route, not the website's 404 page. (#321)

## WS-02 Landing page

Phase 1.

- [x] WS-02.1 The landing page has the sections in `07-site.md`, Landing page, in that order, each describing only what works today: hero, screenshots, the two editions, import and export, drawing and writing, AI, presenting, databases, features, working together on a server, the comparison of every feature, questions with short answers, open source and the footer. The sections about a server show only with a release that has a Docker image (WS-07.9). The quick start and the numbers were left out (owner, 2026-12-30), and so were the templates (owner, 2027-01-01). (#636, reworded with #280)
- [x] WS-02.2 Animations respect reduced motion, and the page loads nothing from other sites and sets no cookies, apart from the analytics beacon the host adds to the live site (Cloudflare Web Analytics, which the owner keeps on, 2026-12-16) and, after the visitor agrees, the usage analytics of WS-11. (#636, #739, reworded with #1568)
- [x] WS-02.3 The databases, formats and the SQL examples on the landing page come from the same source as the app's, or a test checks them against the app's own lists and what its core writes today; the comparison of every feature names each database and each import and export format. (#636, reworded with #280)

## WS-03 Docs pages with search

Phase 1.

- [x] WS-03.1 Docs pages are built from `docs/wiki/` by the sync script; the copied folder is not committed. (#344)
- [x] WS-03.2 The sidebar, table of contents and previous / next links follow the folder `meta.json` files. (#344)
- [x] WS-03.3 The docs search (Fumadocs static search) finds docs pages by their text. (#344)
- [x] WS-03.4 At the first stable release, user docs cover every feature, which a test proves from a list that names, for each accepted feature of `acceptance/README.md`, the docs page and heading that describes it or why a user needs none; it fails on a feature that is not in the list and on a heading that does not exist. The pages are getting started, the canvas editor, import, export, saving (with linked files kept in a folder synced by a cloud provider's desktop app), keyboard shortcuts, self-hosting with the Docker image (Phase 1b; the GitHub Pages guide was removed from the docs, owner 2026-12-12). Until then the pages live today stay as they are (owner, 2026-12-03). (#1555)

## WS-04 Stable and beta site

Phase 4b (moved from Phase 5, 2026-12-28). Plan: [07-site.md](../07-site.md#versioned-builds), decision: [D33](../04-decisions.md#d33-before-the-stable-release) (The site). Today every merge into `develop` changes `/app/` and `/docs/`; from 1.0.0 on these are the stable release. Tests build the site from a fixture repository with tags.

- [x] WS-04.1 Once a stable tag exists, `/`, `/docs/` and `/app/` are built from the newest one, with the channel `stable`, and `/next/`, `/next/docs/` and `/next/app/` from `develop`, with the channel `beta` and a Beta banner that links the stable page; `/next/download/` shows the newest beta, and `/api/` and `/mcp/` exist only at the root. Without a stable tag the site is as it is today (a test for no tag, betas only, one stable, and a stable with a newer beta). (#1437)
- [x] WS-04.2 A merge into `develop` after a stable release changes only `/next/`: a template of the start page and a docs page that only `develop` has are in `/next/app/` and in `/next/docs/` and not in `/app/` and `/docs/`, and About in each names its own version. (#1437)
- [x] WS-04.3 Help and NV-12 lead from each app to the docs of its own site, the docs' switch between stable and beta keeps the page, or goes to the first one when the other has none, and each search finds only its own pages. A server's app does the same by EX-14.3's rule. (#1437)
- [x] WS-04.4 A deep link into either app survives a reload (WS-01.3), `/sitemap.xml` and `/llms.txt` name only stable pages, `/next/` sends `noindex` in its pages, and WS-10.1's link check covers both. (#1437)

Later: the site of older stable versions at `/vX.Y/` (after 1.0.0, WS-04).

## WS-05 llms.txt and Install with AI

Phase 1.

- [x] WS-05.1 `/llms.txt` lists what DBTableSketch is and every docs page with its link and description; `/llms-full.txt` holds the full docs text. (#348)
- [x] WS-05.2 The Install with AI prompt exists on the getting started page; a test checks it uses only commands from the docs. It comes with the Docker image in Phase 1b (owner, 2026-12-12: the docs no longer have the GitHub Pages guide its first version followed, #351). (#821)

## WS-06 Changelog page

Phase 1.

- [x] WS-06.1 `/changelog/` shows the published GitHub releases, newest first, read when the site is built: each with its version, channel, date and a link, a beta with only what the release before it did not have. A search and a filter by kind find entries in every release; older releases load on demand. Before the first release, and where GitHub could not be asked outside CI, it shows `CHANGELOG.md`. (#348, reworded with #280)

## WS-07 Download page

Phase 1b. Plan: [07-site.md](../07-site.md#site-map) (`/download/`, Download page; Install with AI). Self-host means the Docker image (SV-02), with the release binaries of DR-05 beside it.

- [x] WS-07.1 The site build makes `/download/` from the shown release's `release-manifest.json` (DR-05.6) and that release's asset list, read at build time, with no file name written by hand; the build fails when the manifest names an asset the release does not have or a hash that differs from its `SHA256SUMS` (unit tests with a fixture release cover both). While no release has a manifest, the build makes no `/download/` page. (#821)
- [x] WS-07.2 The shown release is, while no stable release exists, the newest pre-release with a manifest, labeled Beta, with the `beta` image tag; once a stable exists, the newest stable with `latest`. A unit test covers only pre-releases, a stable with a newer beta (the stable is shown) and drafts (never shown). The page shows the version, the release date and a link to its release notes, and lists the ten newest other releases that have an image, with the image of their own version. (#821, #280)
- [x] WS-07.3 The Docker command comes first: `docker run -d -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/dbtablesketch/dbtablesketch:<tag>` with the tag from the manifest, then the address to open (`http://localhost:8080`, where setup starts, SV-03); its Copy button puts exactly that command on the clipboard (Playwright reads the clipboard). A choice between stable and beta changes the command, the Compose file and the image; a channel without a release says so and shows no command. (#821, #280)
- [x] WS-07.4 Below Docker the page has one entry per archive in the manifest, grouped by OS (macOS, Windows, Linux), each with its file name, size, a download link to the release asset and its SHA-256, then one link to `SHA256SUMS` with the command that checks a download on each OS (`shasum -a 256 -c`, `Get-FileHash`, `sha256sum -c`) and the command that starts the binary. The same choice between stable and beta; a release without archives says that it comes with Docker alone, and with none in either the section is left out. (#821, #280)
- [x] WS-07.5 The visitor's OS comes first: Playwright with a macOS, a Windows and a Linux user agent finds that OS's group first among the binaries (on macOS `aarch64` before `x86_64` unless the browser reports an x86 CPU); with an unknown user agent or without JavaScript the groups keep the manifest's order; the Docker command stays above the binaries in every case. (#821)
- [x] WS-07.6 A published release updates the page: once DR-05.7 has uploaded the assets, `release.yml` starts `website.yml` on `develop` (a workflow test reads the step), so `/download/` shows the new release with no new commit. (#821)
- [x] WS-07.7 The page carries the Install with AI prompt of WS-05.2, read from the same source file as the getting started page; a test checks the two are the same text and that every command in the prompt appears on `/download/`. (#821)
- [x] WS-07.8 axe finds no violations on `/download/`, and the WS-10.1 link check covers it. (#821)
- [x] WS-07.9 Once a release has a Docker image (the release `/download/` shows, WS-07.2), the landing page's hero has a Self-host button next to Open the app that opens `/download/`, and its section about working together ends with WS-07.3's command from the same source, or a Compose file; the screenshots, the editions and the comparison show Self-Hosted too. A test builds the site with and without such a release and finds all of it, or none and no link to `/download/` anywhere. (#821, reworded with #280)

Later: the beta's own download page on `/next/download/` (with versioned docs, WS-04). Later: a link to the self-hosting docs page (first stable release, WS-03.4). Later: more install channels, Homebrew, Scoop, `.deb` and `.rpm` (before 1.0, `08-releases.md`).

## WS-08 REST API and MCP reference

Phase 4. Plan: [07-site.md](../07-site.md#site-map) (`/api/`, `/mcp/`, Reference pages), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The reference pages). Made at build time from the files the server itself answers with, so the pages and the server cannot differ.

- [x] WS-08.1 A release carries `openapi-v1.json` and `mcp-tools.json`, the bytes of AP-11.1's and MC-07.1's files at its tag, listed in its `SHA256SUMS`. The site build reads them from the release `/download/` shows (WS-07.2) and fails when a hash differs or a file is not what it should be (unit tests with a fixture release). (#1420)
- [x] WS-08.2 `/api/` shows every route of the file with its method, path, scope, parameters, request, answers by status and error codes, and how to send a token; `/mcp/` every tool in the file's order with its description, scope, arguments and error codes. A test compares the built pages with the files, both ways, so nothing is missing and nothing is written by hand. (#1420)
- [x] WS-08.3 While the shown release has no such file, the build makes no such page, and nothing links to it or names it: not the navigation, the docs, `/sitemap.xml`, `/llms.txt` or `/agents.md`. Each page depends on its own file (a test builds the site with neither, one and both). (#1420)
- [x] WS-08.4 Each page names the release it describes and says that the API or MCP runs on one's own server, with `https://your-server.example` in every example, no working token, and no form that sends a request. (#1420)
- [x] WS-08.5 `/mcp/` has the setup texts of MC-05.3 from the same source, with the example address; a test compares them with the app's. (#1420)
- [x] WS-08.6 A release that is published brings its reference with WS-07.6's run, with no new commit. A description's text shows as text: a fixture with HTML in one leaves no element of its own. (#1420)
- [x] WS-08.7 Every route and tool has a heading with a link to it, the pages load nothing from other sites, axe finds no violations on either, and WS-10.1's link check covers both. (#1420)

Later: the reference of the beta beside a stable release, and of older versions (after 1.0.0, WS-08). Later: finding routes and tools with the docs search (after 1.0.0, WS-08).

## WS-10 Website tests

Phase 1.

- [x] WS-10.1 Playwright checks every page loads under the base path and every internal link resolves. (#501)
- [x] WS-10.2 axe finds no violations on the landing page and a docs page. (#501)
- [x] WS-10.3 Lighthouse CI budgets (performance, accessibility, best practices, SEO at least 90) pass for the landing page. (#501)

## WS-11 Usage analytics

Phase 4b (owner, 2027-01-01). Plan: [02-feature-inventory.md](../02-feature-inventory.md), decision: [D41](../04-decisions.md#d41-usage-analytics).

- [x] WS-11.1 Only the published website and its app have usage analytics, and only with both IDs set, the container's (`GTM-...`) and the measurement's (`G-...`). A build for a server, a development build, a pull request's build and a build without an ID, or with one of another form, have no question, load no code of it and ask Google for nothing. (#1575)
- [x] WS-11.2 Before the visitor agrees nothing is asked of Google and no cookie is set. There is one question for the website and the app together, with Accept and No thanks side by side and equally easy; the keyboard reaches it, axe finds no violations on it, and it covers no control of the editor. Embeds and a browser with Global Privacy Control are not asked and not counted, and where the browser blocks storage the visit is not counted either. (#1575)
- [x] WS-11.3 The choice can be changed at any time, from the website's footer and the app's Preferences. Taking it back stops the counting at once and deletes the cookies it set. (#1575)
- [x] WS-11.4 Only names from fixed lists are sent: the page or tool, and the action with its kind. A diagram's name, id and content, a page's title, what follows `?` or `#` in an address, and where on our own site somebody came from are never sent; of another site only its origin is. (#1575)
- [x] WS-11.5 The container's settings are in the repository as a file that Tag Manager imports, and a test checks that its tags read only what WS-11.4 allows. (#1575)
- [x] WS-11.6 A page of the website says what is counted, with what, which cookies there are and how to change the choice. (#1575)
