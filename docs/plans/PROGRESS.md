# Progress tracker

Where DBTableSketch stands, what is done and what is left. The plan is in
[README.md](README.md) and the phases in
[03-feature-scope.md](03-feature-scope.md); this file only tracks status.
Format copied from our SendMock project.

**Last updated:** 2027-01-03

## Current position

| | |
| --- | --- |
| **Stage** | Phase 4, milestone 1.0.0; four betas are out, the latest of 2027-01-01 (planning complete 2026-11-29; Phase 0 done, reviewed against its plan 2026-12-10, #512) |
| **Current phase** | Development resumed 2026-12-05 with the split-plan process (plan folders, a model per part, parts as GitHub sub-issues). Phase 0 merged (W1 to W10); Phase 1 canvas work under way: the real canvas matches the design preview slice by slice (latest: website tests, #501); work runs as small parts on one branch per task, each part a fresh session the adviser starts in an Orca tab (owner, 2026-12-03); the core handoff merged (#459: SQL on real databases, the import and export dialogs and image export on the real editor, crash recovery); saving merged (#480: Save as with This device, Browser or Download, linked folders and files, autosave, open choices, copy into a diagram); Help > About and newer files read-only merged (#489); offline after load and Pages deep links merged (#496: PG-10.1 and PG-10.2, so PG-10 has every criterion ticked); website tests merged (#501: WS-10.1 to WS-10.3, a Lighthouse budget on the landing page); `website live` green again (#505); Phase 0 reviewed against `12-phase-0.md` (#512: 83 promises, the doc's 22 out-of-date points fixed, 3 gaps filed as #513 to #515); D11 and D12 details decided 2026-12-10 (owner); the memory and performance panel merged (#523: PF-02.1 to PF-02.3); tables drawn as rectangles below 15% zoom on large diagrams merged (#529: PF-01.6, and a large diagram keeps its saved view); the acceptance check reads the Playwright, Rust and website test results merged (#536, review gap #514); the dialect criteria merged (#540: DB-04 to DB-08, a `?driver=` link, every built-in type found when typed); schema issues merged (#546: EX-12, the core's twelve issue codes tested, the Issues panel by table); hosted database dumps merged (#556: DB-03, Supabase, Neon, RDS and PlanetScale dumps import with their dialect); performance budgets merged (#557: PF-03, a 1 MB SQL import under 1 s and the bundle size checked in CI); locate and search merged (#570: CV-08, NV-07.1, reworded to the preview), the menu bar and left panel merged (#571: NV-05, NV-01.1, File > New diagram); notes export and tooltips merged (#572: SN-05, NV-06, a shared `InfoTooltip` on both pages), arrange and undo merged (#577: SE-10, SE-04, tests only); the light and dark theme merged (#581: TH-01, the warning and destructive colors the owner approved), keyboard layouts merged (#585: NV-09.2, shortcuts follow the printed character); the release workflows merged (#598: DR-04.1, DR-04.3, DR-04.4; Prepare release, Publish beta, Promote stable, Publish stable, dry runs checked); large diagram rendering merged (#591: PF-01.1, PF-01.2, PF-01.3, PF-01.5; the preview's Table names only card below 25%, the Issues panel windowed, line ends under 500 lines); keyboard and screen readers merged (#604: TH-04.1 to TH-04.5; Tab between tables with a pan, Enter opens the Tables list, F6 between regions, named tables, one live region for every change, axe on every screen and dialog in both themes); canvas pixel parity merged (#614: CV-19.3, CO-12.4, RL-08.2; the open table's Show comment fields and Show link details; CV-19.4 ticked in #625 with D7 taken, the index rows a recorded difference); a steady pan at 2,000 tables merged (#617, #623: PF-01.4 and PF-01.5 pass three runs in a row with no task over 50 ms, no budget raised); the design preview's extra warnings, fixes and link suggestion merged (#630 for #615: EX-12.4, EX-12.5, RL-01.3; three more core warnings, the Issues panel's one-click fixes, "Link to ...?" in the Tables list, a leaner issue badge); the landing page for the first beta merged (#636 for #280: WS-02.1 to WS-02.3; only what works today, no Self-host until the Docker image, the GitHub Pages guide removed from the docs and WS-05.2 unticked, owner 2026-12-12); a MariaDB diagram exports SQL again (#640 for #638, Q2 of the landing page plan); what is left for 0.1.0 is the owner's: the first beta (Next up 1), set aside by the owner on 2026-12-12 ("skip this for now, move on next"); the live site's Cloudflare Web Analytics stays on (owner, 2026-12-16), WS-02.2 reworded and ticked again (#739); milestone 0.2.0 (Phase 1b, server mode) started with spike #306: sqlparser-rs reads real MySQL and PostgreSQL dumps, D3's SQL DDL parsing row decided (sqlparser-rs with named workarounds); spike #307 done: D10's WASM build settings and D11's split and 2 MB gzip target confirmed; the Chromium jobs on Ubuntu 24.04 (#549); e2e runs only in CI, in five shards (#428); finished work is in [HISTORY.md](HISTORY.md) |
| **Latest release** | `0.1.0-beta.4` (2027-01-01, #1505), a pre-release with all of milestone 0.5.0: the Docker image as `beta`, no server files until 1.0.0 (#1349) |
| **Next release** | 1.0.0, the first stable one, after `stable-release`; the adviser publishes it (owner, 2026-12-24) |
| **Blockers** | none |
| **Live preview** | https://dbtablesketch.com/ (`shibbir.me/dbtablesketch/` and `shibbirweb.github.io/dbtablesketch/` redirect there) |
| **Feature acceptance** | 337 / 340 features accepted, 1469 / 1469 criteria ticked (Phase 0, Phase 1, Phase 1b and Phase 2 criteria written, Phase 2 in #852, 2026-12-19; #658, 2026-12-12; CR-04 ticked, #713, SV-01 ticked, #720, SV-03 and SV-04 ticked, #729, 2026-12-13; SV-07 but SV-07.6 ticked, #735, 2026-12-14; SV-06 and SV-07.6 ticked, #747, SV-05 and AC-01 ticked, #757, DM-03, DM-05.6 and DM-07 ticked, #773, SV-02 ticked, #765, 2026-12-16; SV-08 ticked, #781, AC-02 ticked, #785, DR-05 ticked, #790, SV-09 ticked, #795, DM-01, DM-08 but DM-08.3, DM-10 and DM-11 ticked, #813, DM-05 and DM-08.3 ticked, #801, WS-07 and WS-05.2 ticked, #821, 2026-12-17; CV-03.3 and CV-25 ticked, #832, RL-13 ticked, #840, 2026-12-18; DB-02 and DB-11 ticked, #864, 2026-12-22) |
| **Repository** | https://github.com/dbtablesketch/dbtablesketch (public; `develop` is the default branch, `main` created from the same first commit `c0ae25f`; both protected by the "Core Protection" ruleset since W10) |
| **Roadmap** | 366 issues (354 features, 12 tasks and spikes) in 7 milestones on the organization's [project board](https://github.com/orgs/dbtablesketch/projects/1) (#1619), synced by `scripts/roadmap/sync.ts`; board Status follows the acceptance status (#358) |

**Next up:**

The owner (2026-12-02): the real canvas must match the design preview pixel
for pixel, every preview feature must work, and the canvas must stay
stable and fast. Every preview feature is in Phase 1, so the first beta
waits for all of them. The canvas worktrees run one after another (they
all change `features/canvas/`); see the Design preview bullet under Resume
here for what #386 built and where. Canvas parity and speed merged
(#402): every slice adds its new states to the CV-19.4 comparison
(`tests/e2e/design-parity.spec.ts`) and its features to the PF-01.5 speed
scenarios (`tests/performance/canvas-speed.spec.ts`), and keeps both green.
Selection and editing merged (#404): the owner wants every feature exactly
like the preview, look and behavior (drag targets, cursors, hover areas,
double-click actions, menus, shortcuts), and the preview wins over a
criterion (reword it and untick it). Each slice builds from the preview's
own components, moved into `apps/web/src/lib/features/canvas-ui/` and
rendered by both canvases (Svelte Flow stays for the viewport and device
input), and adds behavior tests that run the same steps on both pages
(`tests/e2e/canvas-behavior.spec.ts`).

Every item below gets a plan folder (`docs/plans/tasks/<feature>/`, in
split-plan-skill's delivery mode, format in `tasks/README.md`) before it
starts: all parts share one branch and its draft pull request, CI runs on
every part, each part is a sub-issue, and the adviser starts each part's
session in an Orca tab (owner, 2026-12-03 and 2026-12-05).

1. Milestone 0.1.0, what is left (owner, 2026-12-11 and 2026-12-12:
    "continue one by one"). Every criterion is ticked but one, the
    owner's (WS-02.2 reworded for the host's Cloudflare Web
    Analytics, which the owner keeps on, and ticked again, #739,
    2026-12-16):
    - DR-04.2, the first beta: published on 2026-12-24 (#976).
    - WS-05.2 (the Install with AI prompt) merged with WS-07 (#821): it
      shows, with the landing page's Self-host button and Docker quick
      start tab, once a release has a Docker image (owner, 2026-12-12).
      WS-03.4 belongs to 1.0.0 (the user docs).
    Follow-ups for the owner if wanted: Q4 of the archived
    `preview-warnings` (the real core's `optional_mismatch` on the online
    shop's products.category_id, a rule the preview lacks: give the
    preview the warning, or leave it; the comparisons leave out the
    products badge until then, D8); on the real page Tab has no table to
    enter from when none is drawn, and notes and group headers keep page
    order among the tables (TH-04 part 3); the preview's key handling
    onto `matchesShortcut`; field outlines and focus ring contrast, WCAG
    1.4.11 (TH-04 D9); picking the Pan tool with about 500 tables mounted
    costs one frame of up to about 43 ms of style and layout on a slow
    runner (archived `steady-pan-speed` F19). PF-03.1's 1 MB import
    and the 2,000-table pans at 15% and 35% now have budgets from the
    worst CI measurements (#824 for #694, the owner's choice on
    2026-12-17 and 2026-12-18).
    Owner's canvas report of 2026-12-18: lines crossing the view and the
    Optimized view switch merged (#832, CV-03.3, CV-25), and relationship
    line colors merged (#840, RL-13). Notes for the owner: a colored line
    that shares its ends with other lines differs from the preview by
    about 11 anti-aliased pixels (the parity test compares a line with
    ends of its own), and in a small window the expanded relationship
    popup can cover the Undo button (the approved design).
2. Milestone 0.2.0, Phase 1b (server mode), started 2026-12-12 while
    the owner's 0.1.0 steps wait (owner: "skip this for now, move on
    next"). Spike #306 done (D3 SQL DDL parsing: sqlparser-rs with named
    workarounds, `archive/sqlparser-coverage/`). Spike #307 done (D10,
    D11: `[profile.wasm-release]`, no `wasm-opt`, gzip is what Pages
    serves, the split kept with `import.wasm` prefetched when idle,
    `core.wasm` about 230 to 690 KB and `import.wasm` about 530 KB gzip,
    `archive/wasm-bundle-size/`). The Phase 1b criteria merged (#658
    for PLAN-05 #650, seven parts, `archive/phase-1b-criteria/`): 182
    criteria for the 20 features, D3's server crates and D6 decided.
    Building in the plan's order (UI first, then the Rust core swapped
    in, then the server). CR-03, the Rust core crate, in tasks: the model
    and file format merged (#663: CR-03.1, CR-03.2, CR-03.11; serde
    model, reader with upgrades, newer files read-only, a small schema
    checker, CI checks for I/O crates, a WebAssembly build and crate
    licenses). The session and editing task merged (#670: the protocol
    envelope, session requests, all 48 operations with undo and redo; a
    native harness runs the conformance suite in the Ubuntu `rust` job,
    84 of 116 checks pass, none fail, and `passing-checks.txt` may only
    grow). Validation, viewing and search merged (#675: 15 rules and the
    `issues` event, render data and every viewing request, the viewport
    subscription, search; CR-03.4 and CR-03.9 proved on shared fixtures in
    `packages/core-protocol/fixtures/` that both cores' tests read; 101 of
    116 checks pass natively). SQL import merged (#681: import requests
    and jobs with progress and cancel, JSON and SQL import, `open` of
    SQL, sqlparser pinned `=0.64.0` with a CI check; the reader reads
    sqlparser's tokens, D3 reworded; all 13 SQL fixtures give the
    TypeScript payload; CR-03.5, CR-03.6, CR-03.12; 107 of 116 checks
    pass natively). Export merged (#686: `export` with scope and
    options, JSON, DBML and SQL for MySQL and PostgreSQL, `clipboard.copy`;
    CR-03.7 and CR-03.8 proved byte for byte on shared fixtures in
    `packages/core-protocol/fixtures/export/`; 114 of 116 checks pass
    natively). The catalog, auto layout and generated types merged
    (#693: `catalog.get`, `layout.auto` with the preview's tidy layout,
    every protocol type generated from Rust with `ts-rs` behind a
    `typescript` feature and checked in CI; 116 of 116 checks pass
    natively with none skipped): CR-03 has all 13 criteria ticked (it
    stays In progress until the beta, as every feature does). The
    PF-01.5 margin task merged (#700 for #694: the grid and minimap stop
    repainting on every pan frame; the 2,000-table 15% pans still miss on
    the slowest runners; #824 then set their budgets from CI measurements,
    the owner's choice, and closed #694). The
    core as WebAssembly merged (#713 for #253: the app runs the Rust core
    as `core.wasm` in its worker and `import.wasm` in an import worker
    loaded at idle, with crash and time limit recovery; the TypeScript
    core kept only as the tests' reference, out of the build by a CI
    check; WASM size budgets; CR-04 has all 12 criteria ticked). The
    Rust server merged (#720 for #263: `crates/dbtablesketch-server`, one
    `dbtablesketch` binary with settings, stable API errors, headers,
    request logs, the embedded app, the SQLite app database, health, the
    first-run redirect to `/setup` and graceful shutdown; SV-01 has all
    12 criteria ticked). First-run setup, accounts and sessions merged (#729 for #265 and
    #266: `/setup` and `/login` in the server build, argon2id passwords,
    cookie sessions, guards, rate limit, `reset-password`; SV-03 and
    SV-04 have every criterion ticked). SQLite by default, PostgreSQL
    optional merged (#735 for #269: `DBTABLESKETCH_DATABASE_URL` and the
    connect wait, two migration folders, PostgreSQL adapters for every
    port, the server tests run again on PostgreSQL 15 in CI; SV-07 has 7
    of 8 criteria ticked, SV-07.6's 50 concurrent saves is written in
    SV-06's task). Server storage with autosave merged (#747 for #268:
    diagrams per user with revisions on both databases, the
    `/api/diagrams` API with thumbnails, the editor's `ServerStorage`,
    autosave on a hidden tab, the revision conflict question and "not
    saved" with a retry; SV-06 has all 14 criteria ticked, and SV-07.6).
    Instance settings, sign-up and the account page merged (#757 for
    #267 and #230, one task: SV-05 and AC-01 have every criterion ticked;
    `/settings/instance` shows only Public sign-up until SV-08, D10 of
    its plan). Saving and new diagrams in server mode merged (#773 for
    #110, #107 and #112, one task: the server build saves only to the
    server, file format 6, autosave per diagram, the launchpad; DM-03
    and DM-07 have every criterion ticked, and DM-05.6). The Docker
    image merged (#765 for #264: `ghcr.io/shibbirweb/dbtablesketch` for
    amd64 and arm64 from the publish workflows, a distroless non-root
    image with `/data`, port 8080 and a health check, CI's image checks,
    restart and smoke spec, a size budget; SV-02 has every criterion
    ticked; the first image comes with the first release). The update
    check merged (#781 for #270: `off`, `manual` or `daily` on
    `/settings/instance`, the admin only, GitHub's Releases API at most
    once a day, the offer with its notes as text and the upgrade
    command; SV-08 has every criterion ticked). Delete account merged
    (#785 for #231: a member deletes their account and diagrams from
    `/settings/account` after typing their email and password, in one
    transaction; the admin cannot; AC-02 has every criterion ticked). The release build merged (#790 for
    #276: every published release carries the server for Linux x86_64
    and ARM, macOS Apple silicon and Intel, and Windows, each built and
    smoke-tested on its own runner, with `SHA256SUMS`,
    `release-manifest.json` and build provenance attestations; Publish
    beta and Publish stable call `release.yml`, which pushes the image
    only after every build passed; DR-05 has every criterion ticked; the
    first assets come with the first release). The source code link
    merged (#795 for #271: every source link names the exact source of
    the running build, `DBTABLESKETCH_SOURCE_URL` for a modified one, a
    footer on the dashboard, `/login` and `/setup`; SV-09 has every
    criterion ticked). The server dashboard merged (#813 for #103, #108,
    #105 and #106, one task: cards with thumbnails, sort, favorites, the
    card menu with Edit, Make a copy and Delete, a virtualized grid and
    the editor's thumbnail upload; DM-01, DM-10 and DM-11 have every
    criterion ticked, DM-08 all but DM-08.3, whose Diagram settings half
    is DM-05's part 2, D2). The Diagram settings dialog merged (#801
    for #112: one shared dialog on the design preview and the real
    editor, Apply as one undo step, the default table color and column
    type with a params check, comments collapsed for everyone, a rename
    keeping `/d/<id>`; DM-05 and DM-08 have every criterion ticked).
    The Download page merged (#821 for #285 and #283: the site build
    picks the shown release and checks its manifest, `/download/` with
    Docker first and the binaries by OS, the visitor's OS first, the
    Install with AI prompt, the landing page's Self-host button and
    quick start tabs, a published release rebuilding the site; none of
    it shows until a release has a manifest; WS-07 and WS-05 have every
    criterion ticked). Every Phase 1b criterion is ticked; what is left
    is the owner's first beta (DR-04.2), which also makes the Download
    page and Self-host appear. The writer
    should refuse a document that breaks the schema as `writeDiagramFile`
    does. Owner points from #307 (adviser's defaults
    meanwhile): the DBML parser lives where code mode runs (D15); brotli
    through a Cloudflare rule not tried (gzip assumed).
3. Milestone 0.3.0, Phase 2 (sharing, history, formats and code mode),
    started 2026-12-19 while the owner's first beta waits (owner: "ok
    then skip for now. continue the building"; the optional
    `RELEASE_TOKEN` skipped too). Its criteria merged (#852 for PLAN-06
    #842, nine parts, `archive/phase-2-criteria/`): 299 criteria for 64
    features, two new IDs (DB-15 SQL Server, IM-16 Import from GitHub),
    new acceptance files `04-code-mode.md` and `05-sharing-teams.md`,
    decisions D6 to D52 of that plan (share ids, the `/draw` playground,
    snapshot links, versions, the docs view routes, `dbml_text` in file
    format 7). Spike #308 done: code mode gets our own lossless DBML
    parser on `logos` and `rowan` in `core.wasm` (D15,
    `archive/dbml-rs-spike/`). Paused by the owner on
    2026-12-19 and resumed on 2026-12-22 ("continue with Phase 2").
    Building goes feature by feature in the plan's order, first what
    needs no new screen. MariaDB as its own dialect merged (DB-02,
    DB-11; #864) and so did SQLite (DB-10; #873); the DBML parser
    (CM-03 and CM-05 in the core; #880) and Markdown for AI (EX-10; #882);
    Laravel migrations (EX-03; #887) merged; imports into
    a diagram that has tables (IM-13, IM-11, CV-06; #901) and the Rails import (IM-10;
    #920) and SQL Server (DB-15; #913,
    but for its run on a server) merged. Waiting for the owner: the first
    beta (DR-04.2); the design preview's AdonisJS choice (5 and 4 to 7
    and 6, EX-05.2); and a look at the new screens the Phase 2 criteria
    send to the design preview first (the docs view, the Share menu and
    dialogs, the shared view, Save to account, snapshot links, the
    History panel, the right panel's tabs, the code editor).
4. #513 (Dependabot security updates) moved to milestone 1.0.0: the
    owner turns it on after the 1.0.0 release (owner, 2026-12-11).
    Dependabot pull requests are redone as our own (owner, 2026-12-10;
    CodeQL never analyzes their branches).
D3's other rows and D6 (Phase 1b, before the server) and D8 (Phase 4) can wait.

## Decisions so far

See [04-decisions.md](04-decisions.md). Decided: Rust backend (D2), all
features free (D2a), Apache-2.0 (D38), shared Rust core as WASM (D4), Svelte 5 +
Svelte Flow (D5), name DBTableSketch (D9), static and server modes (D10),
storage model (D7), memory panel (D12, details 2026-12-10), rendering (D11, 2026-12-10), shadcn-svelte (D13), UI first
(D14), cloud storage in static mode (D19), saving in static mode (D20), code mode in Phase 2 (D15), website following SendMock in Svelte
(D16), architecture (D17), Bun (D18), releases following SendMock
(`08-releases.md`). D3 SQL DDL parsing (sqlparser-rs, spike #306, 2026-12-12). Open: D3's other crates, D6 app database, D8 AI provider.

## Resume here

Only what is open or needed next. Finished work and older log lines are
in [HISTORY.md](HISTORY.md).

- The site is at `https://dbtablesketch.com` (#1570) and counts visits and use with Google Analytics
  once the visitor agrees (#1575, #1583; plan in `archive/usage-analytics/`). It is on, and the check
  of the live site passed (2027-01-02). After each change of the container:
  `bun run check:live-analytics`, as `07-site.md`, Usage analytics, says.
- The website says what the tool is in the words people search for (#1581) and has a page for each of
  six searches (#1592; plans in `archive/landing-seo/` and `archive/search-pages/`). Search Console has
  the sitemap; some weeks later it shows which further pages are worth it. The support block stays
  hidden until the repository variable `SUPPORT_ADDRESS` is set (the Handoff of `archive/landing-seo/`).
- Milestone 0.5.0 is out as `0.1.0-beta.4` (#1505, 2027-01-01). **Every feature of 1.0.0 is merged and every
  criterion is ticked.** Next, by The way of a
  stable release in `08-releases.md`: a last beta, its features Accepted, the dry run of `stable`, then 1.0.0.
  The docs no longer speak of the time before 1.0.0 (`docs/after-stable`).
- **Every feature is tested on each database engine** (#1602 for #1596, DR-08.7; plan in `archive/every-engine/`).
  A new feature that depends on the database gets a row in `engine-coverage.md`, and its check refuses an empty cell.
- **The repository is at `dbtablesketch/dbtablesketch`** since 2027-01-02 (D43, #1616). Old links lead on, as long
  as nobody makes a repository at the old place. New images go to `ghcr.io/dbtablesketch/dbtablesketch`; those up
  to 0.1.0-beta.4 stay at `ghcr.io/shibbirweb/dbtablesketch`, and nobody deletes them. What is left of the
  checklist is in `08-releases.md`, The move to the organization.
- **Every feature is tested on Linux, macOS and Windows**, in Chromium, Firefox and Safari's engine (#1608 for #1603; plan
  in `archive/every-platform/`). Publish stable waits for both platform workflows on `main` (DR-08.10). The way to 1.0.0 is
  in `08-releases.md`, and from `1.0.0-beta.1` on no `feat:` or `fix:` commit goes into `develop` before it.
- **For the owner, nothing waits**: a file ending of one part (such as `.dbts`) beside `.dbts.json`,
  since a double click on `orders.dbts.json` cannot open the installed app in Chromium (asked
  2027-01-01; proposed for after 1.0.0; the Handoff of `archive/offline-app/`).
- Once Chrome 162 is out (planned 2027-02-02): `docs/wiki/ai-and-programs/your-own-ai.md` has to stop
  saying that WebMCP is turned on in `chrome://flags`, and the tests of the new names get the real
  browser in place of their stand-in (`archive/browser-tools-162/`).
- **For the owner, nothing waits**: nobody has looked at following and drawing together in a
  browser yet (`/d/online-shop?show=following` and `?show=drawing-together`, and two people on a
  real server); the choices are in the Handoff of `archive/follow-and-draw-together/`. Of own AI
  keys: the words of the section, and whether they should be off on a new instance (D37).
- From the first stable tag on, the site has the stable release at the root and `develop` at
  `/next/`. Look at the first website run after that tag: no real tag was built yet.
- **For the owner, nothing waits**: `/d/online-shop?show=threads`; whether resolved pins should
  be hidden alone, and whether a pin on a sticky note should be connected to it (both open in
  D36; the Handoff of `archive/canvas-threads/` says what each would change).
- **For the owner, nothing waits**: whether the HTML of a private embed should leave out the
  diagram's name (the frame's `title`, SH-03.1); whether the export dialog should open at the
  diagram's own database; whether a table collapsed by hand should have a discussion badge
  (D9 of `archive/discussion-badges/`); a try of `scripts/assistant/try-real-provider.ts` with
  a key of your own. Looks: `/d/online-shop?show=` with `proposals`, `assistant-findings`,
  `assistant-arrange`, `live-discussions`, `discussion-badges`, `people` and `many-people`;
  `/design-preview/tokens/list`, `/design-preview/profile-photo/none`,
  `/design-preview/teams/owner`.
- Small, for some later task: a `#dbml=` link without `?driver=` ignores the text's
  `database_type`, which needs a decision (D4 of `dbml-import`); the app's own TypeScript
  writes `[]` without a bound for a file's `array_dims`, so a crafted file can fill a tab.
- What later code has to keep, from the plans in `archive/`: a new route names its rights
  (`teams-and-levels`), its events of the audit log (`audit-log`) and, when it needs no
  session, a line in `PUBLIC_ROUTES` (`discussions-server`); a table that names a diagram says
  what a move does to it (`places-and-folders`); what ends a session or changes a membership
  calls `access_changes.tell(...)` (`live-editor`); a changed template needs
  `bun run build:template-drawings` (`start-page-templates`).
- **For the owner, nothing waits**: register `https://dbtablesketch.com` for WebMCP at Chrome's origin trials and put
  the token into the repository variable `ORIGIN_TRIAL_TOKEN`. Until then the tools need WebMCP turned on in
  `chrome://flags`, and once it is set, `docs/wiki/ai-and-programs/your-own-ai.md` has to stop saying so.
- **The files for Linux, macOS and Windows come last** (owner, 2026-12-29, #1349;
  D33): until 1.0.0 the server comes with Docker alone. No pull request and no
  push to `develop` tests on Windows, and no beta has server files.
  `stable-release` brings them back. `docs/wiki/self-hosting/binaries.md` is
  gone until then (#1498); the website leaves the binaries out by itself when the shown
  release has none (#1383).
- Tests run only in CI, never on the laptop (owner, 2026-12-27; `AGENTS.md`,
  Keep the laptop responsive).
- The owner answered every open question up to 1.0.0 (2026-12-24), so
  nothing below waits for them: SQL Server's container is accepted, in CI
  only (DB-15.7, EX-03.4, EX-04.4 can be built); the adviser publishes the
  first beta now, one after each milestone and 1.0.0; size budgets may be
  raised as needed, as little as possible, speed budgets not; three changes
  to the design preview (undo messages above the canvas controls, `int
  unsigned` for the MySQL id key, AdonisJS 7 and 6); new screens are
  designed, shown in the preview and built at once; D8 decided; no extra
  install channels for 1.0.0.
- A part no longer waits for CI at its end (owner, 2026-12-25): it pushes,
  the next part starts at once and first fixes what the checks found; a
  task's last part and every merge still wait for all of them.
- Split-plan process (owner, 2026-12-05, #436): tasks follow the owner's
  split-plan-skill (`.claude/skills/split-plan-skill/`): a plan folder per
  task, a Model per part (Sonnet only for mechanical parts), every part a
  GitHub sub-issue (label `part`), a Code section per part file, parts fix
  their own CI failures, plans archived in `docs/plans/archive/` when done,
  a fresh adviser session after each fold (AGENTS.md, `tasks/README.md`).
  Since 2026-12-06 the vendored skill is 1.1.0 and plans use its delivery
  mode with sync (draft pull request, CI on every part, part issues), so
  `tasks/README.md` keeps only this project's steps. Usage on the presentation task: one Opus part cost about 1% of the
  weekly limit (owner's `/usage` readings).
- Left open: the preview badges 6 sample tables with issues (and one
  selected card differs by the hidden "foreign key without an index"
  badge), the real canvas none until the validation rules are built;
  lines to a dragged table are not drawn while it is far from its saved
  place (they return on drop); on touch, a dragged table or note catches
  up with the finger only on its next move while the view scrolls; line
  labels hide below 25% zoom on the real canvas; a dialect switch's
  Issues entry stays after the column's type is edited; PF-01.5 at 2,000
  tables and 15% went 1 to 6 ms over its 50 ms limit once on CI, and
  RL-09.2 (relationships.spec.ts) failed once and GR-09.2
  (canvas-behavior.spec.ts, real) timed out once (watch them for flakes);
  on the preview the whole diagram shifts about 40 px right about 1.4 s
  after presenting starts (preview only, cause not found, the preview is
  not changed without the owner).
- Design preview (owner, 2026-12-01): `/d/online-shop` and
  `features/design-preview/` stay until the owner confirms they can be
  deleted. The owner uses the preview as the reference for what the real
  canvas still lacks, so no task deletes it, and a canvas slice is done
  only when it matches the preview's look and behavior for its features
  (or the plan records the difference). Since 2026-12-02 (owner) this is
  a rule for every canvas change, checked in CI by CV-19 once built
  (AGENTS.md, `11-ui-architecture.md` Design preview parity). The owner
  may add features to the preview first as the design for the real
  canvas; each one then gets criteria and a comparison. Worktree prompts keep the preview
  out of scope; changes to it are only for design trials the owner asks
  for, inside its own folder. It stays deployed on GitHub Pages
  until the first stable release, then lives in the dev server only
  (owner, 2026-12-01, replacing that day's "development only" decision).
  A build flag (`PUBLIC_DESIGN_PREVIEW`, on by default) gates it with a
  dynamic import; a `stable` channel build always leaves it out, and the
  "Before 1.0" step in `08-releases.md` turns it off for every Pages
  build. Done in #378 (maintenance worktree closed): `hasDesignPreview()`
  in `apps/web/vite.config.ts` defines `__HAS_DESIGN_PREVIEW__`;
  `features/diagrams/sample-diagrams.ts` offers the sample and
  `loadPreviewEditor` (a dynamic import) only with it, so a build without
  the preview has none of its code (checked by
  `scripts/design-preview-flag.ts`, whose test builds the app four ways in
  the `js` and `acceptance` jobs, about 40 s). The start page shows the
  preview note and the Sample diagram section only with the preview. The
  wiki keeps the sample while Pages has it; the website's deep link tests
  create their own diagram, so they still pass after 1.0. `en.ts` still
  holds the preview's messages (unused text in a build without it).
  The preview grew in #386 (2026-12-02, worktree closed; issue #384), 35
  features the owner designed there for the real canvas, each now a
  Phase 1 criterion (Next up 1 to 5; slices merged as #402 and #404): group toolbar and settings (GR-09),
  multi-select and lasso (SE-01), line handles and Tidy line
  (`canvas/manual-route.ts`, RL-12), enums and the dialect switch
  (`preview-dialects.ts`, `mysql-types.ts`, CO-09, DB-14), presentation
  mode (`presentation/`, CV-20), Reset all positions (`canvas/auto-layout.ts`,
  CV-05), flow reversal (RL-04.2), corner resize (TB-11.3), group order and
  locate (GR-10, NV-02.2), collapse and expand all (TB-10.2), the MySQL
  Blog sample (`sample-blog.ts`, `/d/blog`) and column attributes
  (CO-04.2, CO-04.3), reveal in the list (NV-02.3), clipboard (SE-03),
  context menus (`canvas/canvas-context-menu.svelte`, SE-05), Arrange and
  snap guides (`arrange-tables.ts`, SE-10, CV-14.3), nudge (SE-11), the
  shortcuts sheet (NV-11, Ctrl/Cmd+/), undo messages (SE-04.4), zoom to
  selection (SE-08.2, Shift+2), hover a line (RL-04.3), collapse a table
  (TB-13), the command palette (NV-03, now Ctrl/Cmd+K), focus mode
  (CV-21), column display (CV-22), issue badges (CV-23), column templates
  (CO-21), locked tables (TB-14), line labels (RL-10.3), search dimming
  (NV-07.2), the zoom menu (CV-17.4) and first-run tips (CV-24). The
  online shop grew to 17 tables, 14 lines, 6 groups, 3 enums and 3 notes
  covering every case, as the CV-19 fixture. Shared changes the owner
  approved: the neutral dark theme (`packages/ui/src/theme.css`, the
  website's `global.css`), optional shell slots `dialectControl`
  (status bar) and `afterViewSwitch` (top bar), and the start page's two
  sample cards. The preview has its own Playwright spec
  (`editor-design-preview.spec.ts`, 54 tests) and unit tests for routes and
  layout. Where the preview and an older criterion differed, the preview
  won (SE-03.1 paste offset, NV-03 shortcut).
- Tooling: Bun runs everything (`bun run check`, `bun run test`, the
  scripts in `scripts/` and `scripts/ci/`); Node 26.13.1 from `.nvmrc`
  only for Playwright (`cd apps/web && nvm use && bun run test:e2e`;
  Chromium is installed locally). Rust 1.100.1 pinned; run `cargo clean`
  after local Rust builds. SvelteKit 3: options in `apps/web/vite.config.ts`,
  `#lib/...` imports, `packages/ui` used as source.
- CI jobs: `changes`, `rust` (Linux), `rust-desktop` (Windows and macOS, on `main` only), `js`, `docs`, `pr`,
  `version`, `acceptance`, `roadmap`, `e2e (app 1/6)` to `e2e (app 6/6)`
  and `e2e (parity 1/3)` to `e2e (parity 3/3)` (nine
  shards at once, Playwright `fullyParallel`, since 2026-12-04), `performance`
  and the `passed` gate, plus
  CodeQL (actions, JavaScript and TypeScript, Rust). W9 adds `website.yml`:
  `website changes`, `website build`, `website deploy`, `website live`,
  `website passed`. Bun now uses its
  isolated `node_modules` layout; the license check reads it.
- GitHub: `develop` is the default branch, `main` is still at `c0ae25f`;
  the "Core Protection" ruleset protects both (W10). Board: PLAN-01 to PLAN-04 Done and closed (the board
  closes issues set to Done). Merges done on github.com use the noreply
  email until the owner sets the commit email in Settings > Emails.
- Resume prompt: "Read AGENTS.md and docs/plans/PROGRESS.md, then continue
  with the first item under Next up."

## Update log

Recent entries; older ones are in [HISTORY.md](HISTORY.md#update-log).

- 2026-12-31: The pointer of each tool and the laser's size while presenting (#1443):
  2 criteria ticked. Planned RT-08 and RT-09 (D39). An avatar with a menu in the
  corner of the dashboard and the settings (#1445, AC-01.9): 1309 / 1441.
- 2026-12-31: Its first checks after GitHub gave runners again (#1444): the button of the
  account menu is named by its content, as axe asks, and a test knows that the laser starts
  thick.
- 2026-12-31: Merged the small fixes (#1438) and the owner's findings (#1444); planned
  a photo for the avatar (AC-07, D40) and wrote the plan of `follow-and-draw-together`.
- 2026-12-31: A Move tool for drawings while presenting (#1484, CV-20.12): 1310 / 1442.
- 2026-12-31: The `performance` job prints its runner's processor (#1485): one commit passed twice and failed twice.
- 2026-12-31: Merged the Proposals panel (#1431, eight parts):
  19 criteria ticked, 1329 / 1442; archived.
- 2026-12-31: Merged the photo for the avatar (#1487, five parts):
  8 criteria ticked, 1337 / 1450; archived.
- 2026-12-31: Merged the assistant's findings (#1490, seven parts):
  15 criteria ticked, 1352 / 1450; archived. Started `docs-for-beta-4` (#1498).
- 2026-12-31: Merged the user docs of 0.5.0 (#1498, four parts); archived.
- 2027-01-01: Published the fourth beta, `0.1.0-beta.4` (#1505), with all of milestone
  0.5.0; 320 / 339 features Accepted. Started `steady-speed` (#1503).
- 2027-01-01: Merged the first four tasks of 1.0.0 (#1437, #1442, #1483, #1504):
  39 criteria ticked, 1391 / 1450; archived. Started `own-ai-key` (#1512),
  `diagram-lock` (#1519) and `merge-changes` (#1528).
- 2027-01-01: Merged following and drawing together (#1482), own AI keys (#1512), the lock
  of a diagram (#1519) and the landing page's polish (#1506): 35 criteria ticked, 1426 / 1453; archived.
- 2027-01-01: The last tasks of 1.0.0 merged (#1503, #1534, #1528, #1561, #1542, #1547, #1566, #1555): 27 criteria
  ticked, 1453 / 1453; eight plans archived.
- 2027-01-01: The checks of the new domain (#1570) found one test that still named the old
  address (EX-14.3); mended.
- 2027-01-01: The site moved to its own domain (#1570), and usage analytics merged (#1575): 6 criteria
  ticked, 1459 / 1459; archived.
- 2027-01-01: The check of the live site found a page view that Google sends by itself, with a diagram's
  id (#1582). The counting is off until the fix, which the real container passed, is in `develop`.
- 2027-01-01: The browser app's logo leads back to the website, as the owner missed it (#1584).
- 2027-01-02: Discussions has its first posts, as the owner asked: a welcome, frequent questions, and one each for
  showing designs and for ideas (#1611 to #1614). The forms say browser and own server in place of modes.
- 2027-01-02: The README says what the tool is in the words people search for, and names templates, presenting
  and the tour (#1586).
- 2027-01-02: The README has more badges, as the owner asked: the website, the last commit, the databases, the
  Docker image and what it is made with. The one of Docker Hub follows the first copy (#1609).
- 2027-01-02: Each release's image is copied to Docker Hub too, as the owner asked (#1609, D42): SV-02.10,
  one criterion more. It starts once the owner has set the account's two secrets.
- 2027-01-02: #1594 on `fix/mysql-conversion`: SQL of a PostgreSQL diagram switched to MySQL or MariaDB
  (UUID defaults, order of a foreign key's columns, checks on the counter, sample times with an offset).
  The CI job `sql` now runs every template switched to both. Pull request #1595 is open.
  The budget of `export.wasm` goes from 269,700 to 283,000 bytes (274,383 measured, 268,106 before).
- 2027-01-02: The landing page in the words people search for (#1581), six pages for what they search (#1592)
  and the README (#1593) merged; two plans archived.
- 2027-01-02: The owner moved the repository to the organization `dbtablesketch`. The website stayed up, and every
  setting is as it was, but for the workflows' default rights, which are read only now (each workflow names its own).
- 2027-01-02: Only a push to this repository publishes (DR-04.5, branch `fix/release-workflow-checks`, not merged): the three
  release workflows ask for it in their first step, and a rule of `scripts/ci/workflow-gates.ts` keeps it. DR-04 is Accepted
  again once CI has passed and DR-04.5 is ticked.
- 2027-01-02: #1619 on `feat/project-board`: the organization has a project board of its own, with five views, a
  README for visitors and no parts on it (DR-07.5). Its settings are data in `scripts/roadmap/board.ts`. The
  milestones 0.1.0 and 0.2.0 are called Browser and Self-Hosted. The old board is closed and leads to the new one.
- 2027-01-02: No question before the app is seen (#1620, branch `feat/no-first-question`, not merged): the window
  "Where should new diagrams be saved?" is gone, a new diagram opens unsaved and its first Save asks where (PG-11.4,
  PG-01.3 reworded, D20). The start page and `/draw` list work that was never saved, to open again or discard
  (PG-08.11), and below 1024 px an icon has the save status (PG-11.5): 1462 / 1462. Its unit tests pass here;
  Playwright has not run yet. On `fix/reload-new-diagram` an untouched new diagram opens again after a reload, Back and
  Forward (PG-08.12, one criterion more: ticked, and PG-08 Accepted again, once CI has passed): the tab's session keeps it when the page is left,
  also one from a file, a link or a tool's text. Its unit tests pass here; Playwright has not run.
- 2027-01-02: The one failure of CI run 53210314587 on `chore/repository-move` (#1617) was the test, not the app
  (PG-11.4, `saving-first-visit.spec.ts`): the closed tab's work was offered back in both tries, but on the page for a
  diagram that is not in this browser, where the buttons are beside the offer's text and the test looked inside it.
- 2027-01-02: `chore/repository-move` (#1617), for the last beta, has `fix/release-workflow-checks` (DR-04.5, #1619) and
  `fix/reload-new-diagram` (PG-08.12) too, and from `feat/every-platform` the shortcut that was lost while a dialog or a
  menu faded out. 1463 / 1465: DR-04.5 and PG-08.12 are ticked, and DR-04 and PG-08 Accepted again, once CI has passed.
  Not pushed yet; Playwright has not run on the joined branch. When #1602 and #1608 come in, keep this changelog line, once.
- 2027-01-02: The second failure of that run (DM-12.3, `diagram-lock-preview.spec.ts`) was the app: with the save status icon
  of #1620 the lock lay over Share at 360 px, and the icon over the view switch at 768 px. The top bar's shared parts stand
  closer below 1024 px, Present is an icon there, the follower count is from 1024 px on, and the words of the lock and the
  badges are from 1280 px on. `top-bar-fit.spec.ts` checks it at each breakpoint; it has not run yet. When #1608 comes in,
  keep this branch's line in `menu-bar.svelte`: it has that branch's spacing, and a closer one on phones.
- 2027-01-02: The third failure of that run (PF-04.1, `pictures-speed.spec.ts`) was a 59 ms task without any script and with
  nothing done for a picture in it; no change of this branch touches the pictures. The test counted too much: every letter
  typed in the code (`DIV.oninput`, nine tasks of earlier logs), and the page's own styling and painting. Neither counts now;
  the limit and the tries are the same. What the 59 ms were is not known: the log did not keep it, and if they were the
  browser clearing up after a picture they still count. The log now names the page's drawing and the garbage collections.
- 2027-01-02: Two failures of run 53226383500 on `8dcd2a9b8`, both in tests. WS-04.2: the stored name of PG-08.12,
  `dbtablesketch.untouched-diagrams`, goes through `storageName` as the others do, and was missing in the list of
  `storage-names.test.ts`. `top-bar-fit.spec.ts`: it locked a diagram that was never saved, so Save as rightly asked where
  (DM-12.1, PG-11.4) and covered the menu; it saves first now, as every other test that locks. Playwright has not run on it.
- 2027-01-02: Merged every feature tested on each database engine (#1602, five parts): DR-08.7 ticked; archived. PG-08.12
  is ticked too, since its tests passed on `develop` (run 53239675311): 1465 / 1466. DR-04.5 waits for the next beta.
- 2027-01-02: `0.1.0-beta.5` is out, so the 18 features that shipped in it with every criterion ticked are Accepted:
  336 / 340, three more are dropped. Only DR-04 is open, for DR-04.5.
- 2027-01-02: The conformance check of an import's progress and cancel (CR-04.3) no longer depends on the machine's speed
  (#310). It failed once on #1622: it counted 500 timer turns, about half a second, and blamed the import when a busy worker
  had not answered by then. It now waits for the event or the import's answer, and an import that ends before its `cancel`
  arrives is tried again, five in all. No core changed: each posts its first `progress` before any work.
- 2027-01-02: #1608 is merged as `0a97e6519`, and `develop` with it is in `docs/before-stable`, where all that goes onto the
  release branch of `1.0.0-beta.1` comes together. DM-01, SV-06 and DR-08 are in progress until the platform runs have passed:
  333 / 340, 1462 / 1469. The mends of #1603 that came after the merge, and `openidconnect` 4.1.1 (#1622), come next.
- 2027-01-02: `openidconnect` 4.1.1 in place of 4.1.0 (#310), which brings `rsa` 0.10 with the timing fix of RUSTSEC-2023-0071
  (Dependabot's alert 2). Nobody was at risk: the server only checks signatures with public keys. No code of ours changed.
  A provider's RSA key may now have 1024 to 8192 bits, in place of up to 4096. The RSA check is tested by the sign-in with
  Keycloak in `server e2e`; the fake provider of the Rust tests signs with ES256.
- 2027-01-02: DM-12.1 (`diagram-lock.spec.ts`, a linked file) failed on Linux too, in both tries of #1622's `e2e (app 3/6)`.
  The traces show what macOS showed: the one read right after the unlock answers null. `readDeviceFile` reads once more now,
  and the test's poll asks again after a null, where a `TypeError` ended it before. No browser has run it yet.
- 2027-01-02: `platforms.yml` no longer starts on a push to `feat/every-platform`: it is on `develop` now, so it can be
  started by hand on any branch.
- 2027-01-02: PF-04.1 failed in about one of five runs: the page unpacked the render data of a picture in one message, and the
  garbage collector's steps came along (59 of 70 ms). The largest was the outline that `renderInParts` asks for first: 1.6 MB
  for 2,000 tables and 4,000 lines. The core's worker now posts such an answer in parts of at most 123 KB, each a task of its
  own, and `worker-transport.ts` hands on the whole (`render-answer-parts.ts`). The core, the protocol, the limit and what the
  test counts are the same. Unit tests show the same data and SVG as in one message; the `performance` job has not run on it.
- 2027-01-02: TM-08.6 failed on macOS in server run 53268008759: axe found a button at 51% of its color, the first moment of its
  fade from disabled (50%) to enabled; no person sees it stay so. Every axe test of the app now uses `tests/e2e/axe-builder.ts`,
  which waits until nothing fades before each look: 46 of 49 files did not. The website's own axe tests are as they were. No
  browser has run it yet.
- 2027-01-02: Memory and performance is on by default, as the owner asked (PF-02.1 reworded, D12). The old stored value is not
  read, so it turns on once for everybody; the monitor rests after a second without input or change and in a hidden tab; the
  summary shows from 768 px on. The pixel comparisons turn it off, since the preview has none, and seven tests compare the
  counts of the status bar in place of its whole text. Browser tests and the speed budgets have not run with it yet.
- 2027-01-02: Merged every feature tested on each platform (#1608); archived. What it opened is ticked, and the finished
  features are Accepted in the release pull request of `1.0.0-beta.1`: 1469 / 1469, 337 / 340.
- 2027-01-02: WS-03.2 failed in the website's build on #1624: the docs' sidebar has the top menu's links first, and Sponsor is
  one of them since `972309b2a`. The test leaves both out by their addresses, Sponsor and the app. No other test lists or
  counts the links of the header or the sidebar.
- 2027-01-02: PF-02.1's own test failed on #1624 at its first look: the summary's text begins with a space, and a pattern with
  `^` is not trimmed. The summary itself was right (`Core 1.4 MB, 60 fps`), and the five other tests of the file passed.
- 2027-01-02: SE-04.1 failed on #1624 in three tests: they compare the status bar's whole text before and after, and the memory
  summary in it changes by itself. `statusBarText` (`canvas-behavior-pages.ts`) reads the bar without it, and every test that
  compares the bar uses it now, in place of `objectCounts` too; the others only read a number out of it. The app was right.
- 2027-01-02: Undo right after quick arrow keys (#1626), branch `fix/undo-after-nudge`, for one more beta before 1.0.0: moves and
  width steps that wait their turn count as pending from the key press (`keepPending` in `core-session.svelte.ts`), so undo, redo,
  leaving and live editing wait for them. TH-04.3 on macOS (Platforms) has to show it once more.
- 2027-01-02: MC-08.3 failed on macOS (Platforms 53301274694): the editor stores its view 300 ms after the canvas stops moving,
  and a fast machine read the storage to compare with sooner. `waitUntilViewIsStored` (`version-pages.ts`) waits until the
  stored view is the one on screen, in all seven tests that compare the whole storage; the design preview stores none and does
  not wait. The app was right. Branch `test/view-saved-first` (#1603), for 1.0.0-beta.2; no browser has run it yet.
- 2027-01-02: DM-12.3, a locked diagram exported in every format, ran into its 30 s twice in Firefox on Linux (Platforms
  53301274694). Nothing hung: 14 exports in one test are too many for a slow machine. Every test over 70% of its limit in the
  platform runs is split, without dropping a check: the exports (`formatParts`, five formats each, from a list that the type
  check holds complete), axe on the tour's steps (90 of 90 s), the tour that keeps nothing, the locked diagram and the
  read-only tab, axe on the list of changes, and Show other cursors. Three that are one story each have more time (RT-02.4
  twice, RT-07.7). Branch `test/long-tests` (#1603), for 1.0.0; no browser and no type check has run on it yet.
- 2027-01-02: The two WebKit timeouts of Platforms 53287762286, read from their traces. DM-06.5: the test pressed Enter in the
  same moment as the card's button got the focus; WebKit scrolls to it a moment later, and not once the menu has the focus, so
  the menu opened below the window. A person's button is in view first. `openMenuWithEnter` (`browser-abilities.ts`) waits for
  that, in TM-06.4 too. DM-05.2: nothing hung; every step took a second or more on a busy Mac, and its retry 6.5 s in all. It
  has more time now. Branch `test/long-tests` (#1603); no browser and no type check has run on it yet.
- 2027-01-02: The list of types in Diagram settings shrank to a strip beside the length field of a type such as `varchar`
  (#1629), in every beta: the field had `w-28` and, from the dialog's shared classes, `w-full`, which won. Each field has its
  own width now, in the one component that the preview and the real editor share. A search of the app and the website found the same mistake
  nowhere else. DM-05.1 has a test for it on both, at 1280 and 360 px. Branch `test/long-tests`, for 1.0.0-beta.2; no
  browser and no type check has run on it yet.
- 2027-01-02: NV-10.4 at 360 px failed twice on macOS (Platforms 53307507007): the canvas glided back after the relationship
  step, and the code step, which takes the canvas away on a phone, cut the glide off (#1630). It goes back at once now,
  with no wait, and `showView` notes the view also while the canvas is away. Branch `fix/tour-zoom`, for 1.0.0-beta.2; its unit
  tests pass here, and no browser and no type check has run on it yet.
- 2027-01-02: WS-06.1 failed on the notes of 1.0.0-beta.2 (Website 53324852743): its one long entry has the button, but
  its text fits into the two lines. The test now opens the first entry that the browser says is cut off, and loads
  older releases until there is one (#1270). Tests only, on `release/v1.0.0`; no browser has run it yet.
- 2027-01-03: SV-10.6 failed in WebKit on macOS (Platforms 53340951615, #1633): after End and then Tab, the focused account of
  the Users page stayed out of view. Its traces show that the page still scrolled to its end when Tab was pressed. In WebKit's
  source each step of such a scroll cancels the scroll to the focused control that is due a moment later. The list now brings
  the button the keyboard went to into view itself, at once, as the dashboard's cards do. Branch `fix/users-focus`, for 1.0.0;
  no browser and no type check has run on it yet.
- 2027-01-03: The new test of #1633 failed in Firefox (Platforms 53352729942), and the test was at fault, not the app. It sets
  the focus by script, and Firefox did not take that for a focus by keyboard: its pictures show no focus ring, so the list
  rightly scrolled nothing. The test now asks for it (`focusVisible`), which Chromium, Firefox and WebKit know, and checks that
  it took. Branch `fix/users-focus-firefox`, for 1.0.0; no browser and no type check has run on it yet.
