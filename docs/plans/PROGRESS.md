# Progress tracker

Where DBTableSketch stands, what is done and what is left. The plan is in
[README.md](README.md) and the phases in
[03-feature-scope.md](03-feature-scope.md); this file only tracks status.
Format copied from our SendMock project.

**Last updated:** 2026-12-31

## Current position

| | |
| --- | --- |
| **Stage** | Phase 4, milestone 0.5.0; three betas are out, the latest of 2026-12-29 (planning complete 2026-11-29; Phase 0 done, reviewed against its plan 2026-12-10, #512) |
| **Current phase** | Development resumed 2026-12-05 with the split-plan process (plan folders, a model per part, parts as GitHub sub-issues). Phase 0 merged (W1 to W10); Phase 1 canvas work under way: the real canvas matches the design preview slice by slice (latest: website tests, #501); work runs as small parts on one branch per task, each part a fresh session the adviser starts in an Orca tab (owner, 2026-12-03); the core handoff merged (#459: SQL on real databases, the import and export dialogs and image export on the real editor, crash recovery); saving merged (#480: Save as with This device, Browser or Download, linked folders and files, autosave, open choices, copy into a diagram); Help > About and newer files read-only merged (#489); offline after load and Pages deep links merged (#496: PG-10.1 and PG-10.2, so PG-10 has every criterion ticked); website tests merged (#501: WS-10.1 to WS-10.3, a Lighthouse budget on the landing page); `website live` green again (#505); Phase 0 reviewed against `12-phase-0.md` (#512: 83 promises, the doc's 22 out-of-date points fixed, 3 gaps filed as #513 to #515); D11 and D12 details decided 2026-12-10 (owner); the memory and performance panel merged (#523: PF-02.1 to PF-02.3); tables drawn as rectangles below 15% zoom on large diagrams merged (#529: PF-01.6, and a large diagram keeps its saved view); the acceptance check reads the Playwright, Rust and website test results merged (#536, review gap #514); the dialect criteria merged (#540: DB-04 to DB-08, a `?driver=` link, every built-in type found when typed); schema issues merged (#546: EX-12, the core's twelve issue codes tested, the Issues panel by table); hosted database dumps merged (#556: DB-03, Supabase, Neon, RDS and PlanetScale dumps import with their dialect); performance budgets merged (#557: PF-03, a 1 MB SQL import under 1 s and the bundle size checked in CI); locate and search merged (#570: CV-08, NV-07.1, reworded to the preview), the menu bar and left panel merged (#571: NV-05, NV-01.1, File > New diagram); notes export and tooltips merged (#572: SN-05, NV-06, a shared `InfoTooltip` on both pages), arrange and undo merged (#577: SE-10, SE-04, tests only); the light and dark theme merged (#581: TH-01, the warning and destructive colors the owner approved), keyboard layouts merged (#585: NV-09.2, shortcuts follow the printed character); the release workflows merged (#598: DR-04.1, DR-04.3, DR-04.4; Prepare release, Publish beta, Promote stable, Publish stable, dry runs checked); large diagram rendering merged (#591: PF-01.1, PF-01.2, PF-01.3, PF-01.5; the preview's Table names only card below 25%, the Issues panel windowed, line ends under 500 lines); keyboard and screen readers merged (#604: TH-04.1 to TH-04.5; Tab between tables with a pan, Enter opens the Tables list, F6 between regions, named tables, one live region for every change, axe on every screen and dialog in both themes); canvas pixel parity merged (#614: CV-19.3, CO-12.4, RL-08.2; the open table's Show comment fields and Show link details; CV-19.4 ticked in #625 with D7 taken, the index rows a recorded difference); a steady pan at 2,000 tables merged (#617, #623: PF-01.4 and PF-01.5 pass three runs in a row with no task over 50 ms, no budget raised); the design preview's extra warnings, fixes and link suggestion merged (#630 for #615: EX-12.4, EX-12.5, RL-01.3; three more core warnings, the Issues panel's one-click fixes, "Link to ...?" in the Tables list, a leaner issue badge); the landing page for the first beta merged (#636 for #280: WS-02.1 to WS-02.3; only what works today, no Self-host until the Docker image, the GitHub Pages guide removed from the docs and WS-05.2 unticked, owner 2026-12-12); a MariaDB diagram exports SQL again (#640 for #638, Q2 of the landing page plan); what is left for 0.1.0 is the owner's: the first beta (Next up 1), set aside by the owner on 2026-12-12 ("skip this for now, move on next"); the live site's Cloudflare Web Analytics stays on (owner, 2026-12-16), WS-02.2 reworded and ticked again (#739); milestone 0.2.0 (Phase 1b, server mode) started with spike #306: sqlparser-rs reads real MySQL and PostgreSQL dumps, D3's SQL DDL parsing row decided (sqlparser-rs with named workarounds); spike #307 done: D10's WASM build settings and D11's split and 2 MB gzip target confirmed; the Chromium jobs on Ubuntu 24.04 (#549); e2e runs only in CI, in five shards (#428); finished work is in [HISTORY.md](HISTORY.md) |
| **Latest release** | `0.1.0-beta.3` (2026-12-29, #1313), a pre-release with all of milestone 0.4.0: Linux and Windows files, the Docker image as `beta`; later betas come as the image alone (#1349) |
| **Next release** | a beta at the end of milestone 0.5.0 (the adviser publishes it; owner, 2026-12-24) |
| **Blockers** | none |
| **Live preview** | https://shibbir.me/dbtablesketch/ (`shibbirweb.github.io/dbtablesketch/` redirects there) |
| **Feature acceptance** | 278 / 339 features accepted, 1352 / 1450 criteria ticked (Phase 0, Phase 1, Phase 1b and Phase 2 criteria written, Phase 2 in #852, 2026-12-19; #658, 2026-12-12; CR-04 ticked, #713, SV-01 ticked, #720, SV-03 and SV-04 ticked, #729, 2026-12-13; SV-07 but SV-07.6 ticked, #735, 2026-12-14; SV-06 and SV-07.6 ticked, #747, SV-05 and AC-01 ticked, #757, DM-03, DM-05.6 and DM-07 ticked, #773, SV-02 ticked, #765, 2026-12-16; SV-08 ticked, #781, AC-02 ticked, #785, DR-05 ticked, #790, SV-09 ticked, #795, DM-01, DM-08 but DM-08.3, DM-10 and DM-11 ticked, #813, DM-05 and DM-08.3 ticked, #801, WS-07 and WS-05.2 ticked, #821, 2026-12-17; CV-03.3 and CV-25 ticked, #832, RL-13 ticked, #840, 2026-12-18; DB-02 and DB-11 ticked, #864, 2026-12-22) |
| **Repository** | https://github.com/shibbirweb/dbtablesketch (public; `develop` is the default branch, `main` created from the same first commit `c0ae25f`; both protected by the "Core Protection" ruleset since W10) |
| **Roadmap** | 339 issues (328 features, 11 tasks; PLAN-05 #650 added 2026-12-12) in 7 milestones on the [project board](https://github.com/users/shibbirweb/projects/8), synced by `scripts/roadmap/sync.ts`; board Status follows the acceptance status (#358): 179 Todo, 154 In Progress, 5 Done (PG-11 to PG-16 added as #409 to #414, 2026-12-02; PG-17 to PG-19, DM-12, EX-13 and EX-14 as #415 to #420, 2026-12-03) |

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

- Milestone 0.4.0 is out as `0.1.0-beta.3`. **Every feature of milestone 0.5.0 has merged,
  and the user docs describe them** (#1498 for #281); next is its beta, `0.1.0-beta.4`. Of
  milestone 1.0.0 these are built and merge once it is released, in this order:
  `stable-and-beta-site` (#1437 for #282), `docs-in-the-palette` (#1442 for #1263),
  `files-with-the-diagram` (#1483 for #419), `follow-and-draw-together` (#1482 for #1446) and
  `canvas-threads` (#1351, no pull request yet). Independent tasks run side by side, at most
  two part sessions (owner, 2026-12-27).
- For the beta after this one: its notes have 107,000 of the 125,000 characters a release may
  have, since they hold everything since the beginning until 1.0.0. **For the owner**: once
  `ORIGIN_TRIAL_TOKEN` is set, `docs/wiki/ai-and-programs/your-own-ai.md` has to stop saying
  that WebMCP is turned on in `chrome://flags`.
- Findings and quick actions of the assistant merged and folded (#1490 for #194, part issues
  #1459 to #1464 and #1489; plan in `archive/assistant-findings/`): a review of the schema
  comes as cards that are applied one by one or together, a suggestion says first what gets
  lost, and Arrange tables lays out what it lists. **For the owner**, nothing waits: a look at
  `/d/online-shop?show=assistant-findings` and `?show=assistant-arrange`.
- The Proposals panel merged and folded (#1431 for #185, part issues #1425 to #1430;
  plan in `archive/proposals-panel/`): whoever may edit a diagram sees what a program
  proposed, looks at it on the canvas and applies, declines or reopens it, as one undo
  step and with a version before it. PR-03.7 passed on fast runners and failed on slow
  ones, on the same commit (#1485); the limits are the owner's. **For the owner**, nothing
  waits: a look at `/d/online-shop?show=proposals`, `?show=proposals-without-live` and
  `?show=proposals-without-live-unsaved`.
- Small fixes merged (#1438 for #1386): the Tables list shows an index's expression and
  keeps it, and a running answer of the assistant draws less in each frame (AI-03.4).
- Connect an agent and the reference pages merged and folded (#1420 for #221, part
  issues #1415 to #1419; plan in `archive/mcp-setup-and-reference/`): the page of one's
  API tokens has the settings for four programs, a release carries `openapi-v1.json` and
  `mcp-tools.json`, and the website makes `/api/` and `/mcp/` from them. The live site
  shows both with the first release that has the files. **For the owner**, nothing waits:
  a look at `/design-preview/tokens/list`.
- The assistant's panel merged and folded (#1400 for #191, part issues #1390 to #1399;
  plan in `archive/assistant-panel/`): on a server whose admin has set a provider up,
  whoever may edit a diagram asks for changes beside it, looks at the suggestion on the
  canvas and applies it as one undo step. The chat stays in the browser. A text of
  128,000 tokens passes its 50 ms with no room (52 and 71 ms, then 50): when the
  `performance` job fails on it again, it is a task; the limit is the owner's. **For the
  owner**, nothing waits: a look at the panel in a server build, `/draw/d/online-shop?show=assistant`.
- The MCP server merged and folded (#1412 for #216, part issues #1402 to #1411; plan
  in `archive/mcp-server/`): an agent connects to a server at `/mcp` with an API token
  and has eight tools, which list and read diagrams, make new ones and links, and
  propose changes; none applies, shares or deletes. An admin can let programs without
  a token make links, off at first. Two official clients and the conformance suite run
  in CI. MC-04.3 came with `proposals-panel`.
- Proposals on the server merged and folded (#1381 for #184, part issues #1373 to
  #1380; plan in `archive/proposals-server/`): a program with a `read_write` token
  sends a change, and a signed-in person reads, applies, declines, reopens or deletes
  it through `/api`. Applying stores a version, the change and the new state
  together. PR-05.2 came with `proposals-panel`.
- The landing, download and changelog pages are new (#1383 for #280, 2026-12-30, the
  owner's own work with a session). In its comparison of Browser and Self-Hosted the
  Browser picture names nobody and the other one has User 1 to User 3 (owner,
  2026-12-30: real names look too personal). **For the owner**: name the site's sitemap in the
  `robots.txt` of shibbir.me and in Search Console.
- The assistant on the server merged and folded (#1366 for #191, part issues #1357 to
  #1365; plan in `archive/assistant-server/`): the provider an admin sets up, one
  question about a diagram answered as a stream, suggestions that the core checked,
  limits and failures. **For the owner**,
  before a release has the assistant, nothing waits for it: try
  `scripts/assistant/try-real-provider.ts` with a key of your own, for each kind of
  provider and one local model; its first lines say how.
- Making a diagram through `/v1` merged and folded (#1347 for #210, part issues
  #1341 to #1346; plan in `archive/api-creating/`): SQL, DBML, a document or a
  patch makes a diagram, laid out; imports have places of their own, and a request
  sent twice with one `Idempotency-Key` makes one diagram. Not ticked: AP-01.3 to
  AP-01.5, AP-09.1, AP-10.1 and AP-11.3 (`proposals-server`, `mcp-server`). To do,
  small: a `#dbml=` link without `?driver=` ignores the text's `database_type`,
  which needs a decision (D4 of `dbml-import` lets the diagram's dialect win).
- Reading a schema through `/v1` merged and folded (#1332 for #208, part issues
  #1326 to #1331; plan in `archive/api-reading/`): the schema as JSON or
  Markdown at two levels, the whole document, the types, the patch format,
  entity tags and the admin's limit. Not ticked:
  AP-10.1 and AP-11.3 (`proposals-server`). To do, small: the app's own
  TypeScript writes `[]` without a bound for a file's `array_dims`
  (`column-types.ts` of the tables panel, `change-words.ts` of the version
  history, the TypeScript core), so a crafted file can fill a browser tab.
- The review of changes and Take to your AI merged and folded (#1323 for #200,
  #198 and #186, part issues #1314 to #1322; plan in `archive/change-review/`):
  Edit > Take to your AI copies the schema and a question for any chat, and the
  chat's answer is reviewed on the canvas before one undoable Apply. For the owner: a look at Take to your AI in
  `/d/online-shop`.
- API tokens and the first routes of `/v1` merged and folded (#1310 for #205,
  part issues #1301 to #1309; plan in `archive/api-tokens/`): `/settings/tokens`,
  a team's tokens, the list of diagrams, one diagram, `openapi/v1.json`, and the
  admin's switch `api_open`. Not ticked: AP-01.3, AP-01.4, AP-01.5, AP-09.1
  and AP-10.8 (`03-feature-scope.md`, Ticked after). For the owner: a look at `/design-preview/tokens`.
- Upgrades of every published release merged and folded (#1300 for #1270, part
  issues #1296 to #1299; plan in `archive/release-upgrades/`). A release needs no
  work for it: Prepare release adds its diagram file, and the list comes from
  GitHub. DR-08.4 to DR-08.6 are `stable-release`'s.
- **The files for Linux, macOS and Windows come last** (owner, 2026-12-29, #1349;
  D33): until 1.0.0 the server comes with Docker alone. No pull request and no
  push to `develop` tests on Windows, and no beta has server files.
  `stable-release` brings them back. `docs/wiki/self-hosting/binaries.md` is
  gone until then (#1498); the website leaves the binaries out by itself when the shown
  release has none (#1383).
- The third beta, `0.1.0-beta.3`, is published (#1313, 2026-12-29): notes, files,
  checksums, attestations, the image and the live app checked. The 40 features it
  completes are Accepted, CM-03 too: 45 `performance` runs on `develop` passed
  since the second beta and none failed (#1079, closed).
- The criteria of 0.5.0 and 1.0.0 merged and folded (#1254 for #1247, part
  issues #1248 to #1253; plan in `archive/phase-4-criteria/`): 51 features, 285
  criteria, D29 to D34 and 22 tasks in two lanes. What the owner may want to
  change, nothing waits for an answer (the whole list is in that plan's
  Handoff): an API token, MCP and the assistant only propose, and a person
  applies; the assistant is on servers only; an exported PNG or SVG holds the
  diagram, but not for a private diagram on a server; ChatGPT cannot connect
  before 1.0.0, since it wants OAuth; the lock of a diagram guards against slips
  only; from 1.0.0 on the newest work is at `/next/`.
- The Rust tests have a CI job of their own, `rust tests (SQLite)` (#1384), since the
  lints, the release builds and 184 test programs filled one runner's disk. Each Rust
  job prints the room left on its disk. When `rust tests (SQLite)` or `server tests
  (PostgreSQL 15)` runs short again, it is split by package next. `server e2e` took 46
  minutes on one runner: `server e2e build` builds the app and the binary once, and five
  jobs run the tests with them (owner, 2026-12-30). Next, if the packed test programs
  are small enough: the same for the Rust tests. Once merged: the
  required checks (`sync-required-checks.ts`), and `develop` into every open branch.
- A person's own AI key on a self-hosted server is planned (owner, 2026-12-30):
  AI-13, D37, task `own-ai-key` in milestone 1.0.0, after `assistant-panel` and
  `assistant-findings`, not started.
- A photo for the avatar merged and folded (#1487 for #1448, part issues #1449 to #1452
  and #1486; plan in `archive/profile-photo/`): on a server a person uploads a photo of
  up to 5 MB, which the browser makes small, and people who are signed in see it wherever
  the avatar is. An admin can remove one. **For the owner**, nothing waits: a look at
  `/design-preview/profile-photo/none`, and at messages, team members, Manage access and the
  Users page, which have an avatar before the name now.
- Following a person and drawing together while presenting are planned (owner,
  2026-12-31): RT-08 and RT-09 with 15 criteria and D39, task
  `follow-and-draw-together` in milestone 1.0.0, about 6 parts, not started. It is
  lane B's first after `proposals-panel`.
- Presentation mode (#1443, the owner's findings of 2026-12-31) merged: the pointer looks
  like the chosen tool, the laser starts thick (#1444), and the Move tool (#1484), on both
  canvases. To do once `follow-and-draw-together` has merged: near an edge of the view the
  preview scrolls while something is drawn or a drawing is moved, and the editor does not
  (CV-19).
- Threads pinned on the canvas are planned (owner, 2026-12-29: keep the
  discussions and add threads on the canvas beside them): DS-11 to DS-13 with 17
  criteria and D36, task `canvas-threads` in 7 parts, not started. A canvas thread is
  stored as a discussion with a pin, free on the canvas or connected to a table
  or a group, and has a tab of its own. The owner wants it
  before 1.0.0: it is B12, the first task of lane B in that milestone, after
  `proposals-panel` and `assistant-findings`.
- Tools for an agent in the browser (WebMCP) merged and folded (#1339 for #1311,
  part issues #1334 to #1338; plan in `archive/webmcp/`): the open page lets an
  agent open a schema, read the diagram and suggest changes that a person
  applies; a switch in Preferences and the admin's `api_open` turn it off. **For
  the owner**, nothing waits for it: register `https://shibbir.me` for WebMCP at
  Chrome's origin trials and put the token into the repository variable
  `ORIGIN_TRIAL_TOKEN`; until then the tools need WebMCP turned on in
  `chrome://flags`. **To do before 2027-02-02**: Chrome 162 ships
  `window.toolManager` in another shape, and `browser-tools.ts` has to know it.
  Not looked at: a dialog that is open while an agent suggests changes.
  `export.wasm` has about 1,600 bytes left of its budget.
- The patch format and the prompts merged and folded (#1285 for #204, #202 and
  #203, part issues #1280 to #1284; plan in
  `archive/patch-contract-and-prompts/`): Tools > AI prompts, `/agents.md`, and
  the format of `#patch=` links as a JSON Schema on the website. Open: AL-03.1
  waits for `api-reading`, AL-03.4 for `api-creating`, AL-02.2 and AL-02.3 for
  `mcp-setup-and-reference`. The task that builds proposals decides whether a
  proposal's `table.add` may carry `records` (D30 says that a proposal cannot
  change sample rows).
- Discussions live, with mentions and mails, merged and folded (#1278 for #175
  and #1057, part issues #1271 to #1277; plan in
  `archive/discussions-live-and-mails/`): what others write shows at once, `@`
  mentions people, and a mail goes out after two minutes when the message is
  still unread. For the owner: a look at `/d/online-shop?show=live-discussions`.
  Known limits: after a restart while an answer's mail waits for another try, no
  other mails for that thread until it is read; without a live connection a
  mention that a change adds to an older message that is not loaded stays unread
  until the thread is opened again.
- The pictures of a large diagram merged and folded (#1268 for #1245 and
  #1097, part issues #1264 to #1267; plan in
  `archive/large-diagram-pictures/`): a thumbnail and a share image of 2,000
  tables stopped the page for 2.6 seconds, and make no task over 50 ms of
  their own now. The margin is thin: the public diagram needed the test's
  second attempt in two runs (51 and 53 ms). The first share image takes 38 of
  its 60 seconds on CI.
- Discussions on the canvas merged and folded (#1261 for #178, part issues
  #1256 to #1260; plan in `archive/discussion-badges/`): badges, deleted
  objects, attaching elsewhere, and hiding the badges. For the owner: a look at
  `/d/online-shop?show=discussion-badges`, and whether a table collapsed by
  hand should have a badge too (D9; today it has none).
- Discussions in the editor merged and folded (#1237 for #177, part issues
  #1228 to #1236; plan in `archive/discussions-panel/`): a tab of the right
  panel, on a server only. `discussionsInEditor` is the one way in from the
  editor, and is undefined in the static build. For the owner: a look at
  `/d/online-shop?show=discussions` (server build or dev server). On a French
  keyboard no key starts a new discussion; the menus do.
- Who else is in a diagram merged and folded (#1243 for #174 and #1056, part
  issues #1238 to #1242; plan in `archive/presence/`): avatars, pointers,
  outlines and code cursors, and Restore says who is editing. For the owner:
  a look at `/d/online-shop?show=people` and `?show=many-people`; colors
  follow the order of joining, so they change when somebody earlier leaves.
- Live editing in the editor merged and folded (#1213 for #173, part issues
  #1203 to #1212; plan in `archive/live-editor/`): several people edit one
  diagram on a server, on the canvas and in the code. A place that ends a
  session or changes a membership calls `access_changes.tell(...)` after its
  transaction, and a new `AuditKind` is sorted into `can_change_access` in
  `tests/live_access.rs`. A new banner goes behind those above the canvas and
  is loaded as they are (`load-live-saving.ts`).
- Single sign-on merged and folded (#1223 for #172 and #1052, part issues
  #1215 to #1222; plan in `archive/single-sign-on/`).
  The server e2e job signs in at a real Keycloak in a container.
- Discussions on the server merged and folded (#1202 for #176, part issues
  #1197 to #1201; plan in `archive/discussions-server/`). A route that shows a diagram without a session
  needs a line in `PUBLIC_ROUTES` and a request in
  `tests/discussions_in_public.rs`.
- Invitations and notices by email merged and folded (#1195 for #1060 and
  #1051, part issues #1190 to #1194; plan in `archive/email-notifications/`).
  AC-06.7 is ticked after `single-sign-on`: the notice for a connected
  provider is a variant of `AccountChange` in `mail_text.rs`. A new kind of
  notice is an entry in
  `NOTIFICATION_KINDS` and takes no migration.
- The code of a diagram that several people edit merged and folded (#1174 for
  #1055, plan in `archive/live-code/`). No editor uses it yet. RT-06.3 and
  RT-06.4 have their Rust tests and are ticked after `live-editor`, which adds
  the browser's. A change of an enum or a schema still reads the whole text,
  about 0.35 to 0.45 s on 2,000 tables.
- Embeds of private diagrams merged and folded (#1188 for #242, part issues
  #1185 to #1187; plan in `archive/private-embeds/`). The HTML that Share
  gives names the diagram in the frame's `title`, as SH-03.1 has it, so
  readers of the other page can find the name there: for the owner to say
  whether a private one should leave it out. All JavaScript was at 986,881 of
  990,000 bytes before its last part.
- Folders and moving a diagram merged and folded (#1181 for #104 and #113,
  part issues #1177 to #1180; plan in `archive/places-and-folders/`).
  A new table that
  names a diagram has to say what a move does to it (`tests/diagram_moves.rs`
  lists them). All JavaScript may be 990,000 bytes now, 981,960 measured.
- User management merged and folded (#1167 for #1061, part issues #1163 to
  #1166; plan in `archive/user-management/`). Suspending or deleting an account
  ends its live connections with their check every 30 seconds; at once is
  RT-04.4 in `live-editor`. All JavaScript may be 980,000 bytes now, 971,788
  measured.
- The server's order of live changes merged and folded (#1154 for #1053, #173
  and #1056, part issues #1147 to #1153; plan in `archive/live-server/`). No
  editor connects yet. On 2,000 tables a batch takes 0.7 to 5.2 ms (median);
  17 of 1,200 took over RT-01.9's 20 ms, probably the runner's disk, which
  `live-editor` has to settle. A save beside live editors is stored whole for
  24 hours (5.9 MB there): for `live-editor` too.
- The audit log merged and folded (#1162 for #1063, part issues #1157 to
  #1161; plan in `archive/audit-log/`). SV-12.2 is ticked after
  `single-sign-on`; what exists today is tested. A new route below `/instance`, a team or a diagram has to name its
  events, and the page needs a sentence for a new kind. Its migration is 0015;
  0014 came with `live-server`.
- People, groups and guests merged and folded (#1146 for #167 to #171, part
  issues #1138 to #1145; plan in `archive/people-and-guests/`). The export
  dialog always opens at PostgreSQL, as in the design preview, so a guest on a
  MySQL diagram first has to choose MySQL: for the owner to decide.
- Email and the password reset merged and folded (#1137 for #1062 and #1059,
  part issues #1131 to #1136; plan in `archive/email-sending/`). Email is off
  until the admin sets it up. Open on purpose: SV-11.6 names a mailed
  invitation and AC-05.5 the notice mail, both `email-notifications`; AC-05.2
  and AC-05.3 name accounts without a password, which come with
  `single-sign-on`.
- The diagram as a PDF merged and folded (#1129 for #1124, part issues #1126
  to #1128; plan in `archive/canvas-pdf/`). It is made from the image export's
  drawing, so both show the same. 500 tables take 468 ms on CI (budget
  600 ms) and 73 kB. All JavaScript is 905,462 bytes of 910,000, so the next
  feature will need more. The import dialog may lose its title on a phone, as
  the export dialog did (D13); nobody has looked. EX-15 is Accepted after the
  next beta.
- Tools and templates on the start page merged and folded (#1123 for #223,
  part issues #1119 to #1122; plan in `archive/start-page-templates/`). They
  took the place of the design previews, whose addresses still open. The
  gallery of 200 and more is dropped (D28): #224 to #228 and #287 are closed.
  All JavaScript is 883,013 bytes of 890,000. Nobody has looked at the
  dashboard's question where a template goes; its tests and axe pass. After
  a change of a template run `bun run build:template-drawings` in `apps/web`.
- Undo of one's own steps merged and folded (#1117 for #1054, part issues
  #1112 to #1116; plan in `archive/own-undo/`). RT-05.1, RT-05.5 and RT-05.6
  are ticked after `live-editor`, which also gives the notices a person's
  name. Undoing the delete of 2,000 tables is 4 to 7% slower than before,
  redo about 45 times faster; the delete itself is about 13% slower (1.78 s
  for 1.58 s, native) and the cause is not known. No criterion limits it.
- Teams and access levels merged and folded (#1110 for #165, part issues
  #1100 to #1109; plan in `archive/teams-and-levels/`, choices in its
  Decisions). Every route below a diagram or a team stands in a table of
  rights, and a route without a row stops the server and its tests. TM-01.6
  to TM-01.8 and TM-05.4 are ticked after later tasks. User groups have no
  page yet (`people-and-guests`). For the owner: a look at
  `/design-preview/teams/owner` and `/design-preview/invitation/`.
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
- E2E in CI only (2026-12-04, owner, #428 merged: the laptop hung while
  part sessions ran Playwright): sessions never run Playwright locally;
  the e2e job runs as nine shards at once (`e2e (app 1/6)` to
  `e2e (app 6/6)`, `e2e (parity 1/3)` to `e2e (parity 3/3)`, about 5
  minutes each instead of 12 in one job), required by the ruleset; CI
  artifacts are kept 1 day. Every task's pull request opens as a draft
  when its branch is created, so CI checks each part's push; the last
  part marks it ready (AGENTS.md, `tasks/README.md`). Temp files go in
  `~/prefetch/dbtablesketch/<task>/` (owner), which the owner clears.
  New e2e tests go in small spec files per feature (owner, 2026-12-04;
  AGENTS.md, Small e2e files), and `design-parity-*.spec.ts` files join
  the parity shards.
- Small parts (2026-12-03, owner): sessions ran out of context on whole
  features, so every task is now split into parts in a plan folder
  (`docs/plans/tasks/<feature>/` since 2026-12-05), each done by a fresh headless session the adviser
  starts in an Orca tab in the feature's worktree. All parts share one
  branch and only the last part opens the pull request, so develop never
  gets a half-done feature (owner, 2026-12-03, replacing one pull request
  per part); part sessions commit and push without asking. Done so far
  this way: groups pan speed (#424), tables and view (#426), lines and
  layout (#429) and columns and dialects (#431). The adviser
  launches parts with `~/.local/bin/orca-run-part` and checks first that
  no session already runs in the worktree: Orca sometimes reports a
  failed tab creation ("Timed out waiting for terminal handle") and
  starts the session anyway, up to a minute later; the script waits 3
  minutes for such a tab before reporting a failure.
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

- 2026-12-27: Merged the repairs after the second beta (#1095, four parts);
  archived. No criterion ticked.
- 2026-12-27: The user docs brought up to `0.1.0-beta.2`: Switch diagram,
  identity columns on SQL Server, the versions in the install steps.
- 2026-12-27: Merged teams and access levels (#1110, ten parts):
  25 criteria ticked, 878 / 1092; archived.
- 2026-12-27: Merged undo of one's own steps (#1117, five parts):
  4 criteria ticked, 882 / 1092; archived.
- 2026-12-27: Merged tools and templates on the start page (#1123, four
  parts): 8 criteria ticked, 890 / 1105 with the five new ones of EX-15;
  archived.
- 2026-12-27: Merged the diagram as a PDF (#1129, three parts):
  5 criteria ticked, 895 / 1105; archived.
- 2026-12-27: Merged email over SMTP and the password reset by mail
  (#1137, six parts): 10 criteria ticked,
  905 / 1105; archived.
- 2026-12-27: Merged people, groups and guests on a diagram
  (#1146, eight parts): 21 criteria ticked,
  926 / 1105; archived.
- 2026-12-27: Merged the audit log (#1162, five parts):
  6 criteria ticked, 932 / 1105; archived.
- 2026-12-27: The text of a primary button under the pointer had a
  contrast of 4.44:1 in light mode, which made the axe test of the import
  dialog fail now and then: the hover color is 85% now, as on the app's
  other primary buttons (4.90:1; #1183, also in the design preview).
- 2026-12-27: Merged the server's order of live changes (#1154, seven parts):
  8 criteria ticked, 940 / 1105; archived.
- 2026-12-27: Merged user management (#1167, four parts):
  8 criteria ticked, 948 / 1105; archived.
- 2026-12-28: Merged folders and moving a diagram (#1181, four parts):
  11 criteria ticked, 959 / 1105; archived.
- 2026-12-28: Merged embeds of private diagrams (#1188, three parts):
  6 criteria ticked, 965 / 1105; archived.
- 2026-12-28: Merged invitations and notices by email (#1195, five parts):
  13 criteria ticked, 978 / 1105; archived.
- 2026-12-28: Merged the code of a live diagram (#1174, six parts):
  3 criteria ticked, 981 / 1105; archived.
- 2026-12-28: Merged discussions on the server (#1202, five parts): 12 criteria
  ticked, 993 / 1105; archived.
- 2026-12-28: The source link says "Star on GitHub" in place of "Source code"
  (owner; #1225); its address stays (SV-09).
- 2026-12-28: Merged single sign-on (#1223, eight parts): 19 criteria
  ticked, 1012 / 1105; archived.
- 2026-12-28: Merged live editing in the editor (#1213, ten parts): 25
  criteria ticked, 1037 / 1105; archived.
- 2026-12-28: Merged who else is in a diagram (#1243, five parts): 11
  criteria ticked, 1048 / 1105; archived.
- 2026-12-28: Merged discussions in the editor (#1237, nine parts): 26
  criteria ticked, 1074 / 1105; archived.
- 2026-12-28: Merged the criteria of 0.5.0 and 1.0.0 (#1254, six parts):
  1074 / 1389 criteria now; archived.
- 2026-12-29: Merged discussions on the canvas (#1261, five parts): 13
  criteria ticked, 1087 / 1389; archived.
- 2026-12-29: Merged the pictures of a large diagram (#1268, four parts): 4
  criteria ticked, 1091 / 1389; archived.
- 2026-12-29: The fold's CI failed on DS-03.7: the badges' tests pressed Zoom
  out while the zoom was still gliding and went past 50%. The helper now
  waits for each step (`discussion-badge-steps.ts`, the same change as on
  `feat/discussions-live-and-mails`), and goes to `develop` with this fold.
- 2026-12-29: Dependabot's #1255 redone as our own update for #310:
  `taiki-e/install-action` 2.91.8, pinned to its tag's commit.
- 2026-12-29: Merged discussions live, with mentions and mails (#1278, seven
  parts): 17 criteria ticked, 1108 / 1389; archived. Every task of 0.4.0 is
  merged now. TM-08.9's test waits for a fade that may be called off.
- 2026-12-29: Merged the patch format and the prompts (#1285, five parts):
  11 criteria ticked, 1119 / 1389; archived. The first task of 0.5.0.
- 2026-12-29: Planned WebMCP for the owner: MC-08 (8 criteria), D35, 1119 / 1397.
- 2026-12-29: Published the third beta, `0.1.0-beta.3` (#1313): 40 features
  Accepted, 278 / 332. #1079 closed: no `performance` run on `develop` failed
  since the second beta. This file is short again.
- 2026-12-29: Merged the upgrades of every published release (#1300, four parts): 3
  criteria ticked, 1122 / 1397; archived.
- 2026-12-29: Merged API tokens and the first routes of `/v1` (#1310, nine parts):
  17 criteria ticked, 1139 / 1397; archived.
- 2026-12-29: Merged the review of changes and Take to your AI (#1323, nine parts):
  11 criteria ticked, 1150 / 1397; archived.
- 2026-12-29: The files for Linux, macOS and Windows moved to the end (#1349):
  until 1.0.0 the server comes with Docker alone.
- 2026-12-29: Merged reading a schema through `/v1` (#1332, six parts):
  14 criteria ticked, 1164 / 1397; archived.
- 2026-12-29: Planned threads pinned on the canvas (DS-11 to DS-13, D36), as the
  owner asked: 17 criteria, 1164 / 1414.
- 2026-12-30: Merged the tools for an agent in the browser (#1339, five parts):
  8 criteria ticked, 1172 / 1414; archived.
- 2026-12-30: The top bar gets a button AI, as the owner asked, since nobody finds AI in
  the Edit menu: AI-10.8, one criterion more. The assistant's panel becomes the first
  item of its menu (AI-01.7).
- 2026-12-30: Planned a person's own AI key (AI-13, D37), as the owner asked: 8
  criteria, 1173 / 1423.
- 2026-12-30: The license changes from AGPL-3.0 to Apache-2.0, as the owner decided
  (#1388, D38).
- 2026-12-30: The app opens at its start page and no longer at the diagram that was
  open last, as the owner asked (#1355, #1356): PG-08.9 dropped, PG-08.10 in its place.
- 2026-12-30: Small fixes (#1369): warnings name a relationship without a name by
  its tables, key marks in the docs view do not break, ids in links are encoded.
- 2026-12-30: The Rust tests get a CI job with a disk of their own, and the server's
  Playwright tests run on five runners from one build, as the owner asked (#1384).
- 2026-12-30: A README with a banner, the features that work today, Self-Hosted, a
  quick start and links to the docs, as the owner asked (#1371).
- 2026-12-30: The README's banner shows a table open in the left panel, as the owner
  asked (#1371).
- 2026-12-30: The README and the contributing guide ask people for issues, features
  and security reports, as the owner decided (#1371).
- 2026-12-30: Merged making a diagram through `/v1` (#1347, six parts):
  13 criteria ticked, 1186 / 1423; archived.
- 2026-12-30: Merged the assistant on the server (#1366, nine parts):
  18 criteria ticked, 1204 / 1423; archived.
- 2026-12-30: Merged proposals on the server (#1381, eight parts):
  32 criteria ticked, 1236 / 1423; archived.
- 2026-12-30: Demo users in place of names in the landing page's comparison of
  Browser and Self-Hosted (#280, the owner's wish).
- 2026-12-30: Merged the MCP server (#1412, ten parts):
  38 criteria ticked, 1274 / 1423; archived.
- 2026-12-30: Merged the assistant's panel (#1400, ten parts):
  20 criteria ticked, 1294 / 1423; archived.
- 2026-12-30: The speed of hostile messages (DS-10.5) is measured in the `performance`
  job, and the AI tab is compared with gray text edges: both tests failed by chance.
- 2026-12-30: The test of a long answer (AI-03.4) waits for its end with a script, since
  Playwright's own waiting kept a slow page from drawing it; it failed on `c7984835` and
  twice on #1422. Its speed is measured until all of it is drawn, not only until it ended.
- 2026-12-30: Merged Connect an agent and the reference pages (#1420, five parts):
  12 criteria ticked, 1306 / 1423; archived.
- 2026-12-31: The pointer of each tool and the laser's size while presenting (#1443):
  2 criteria ticked. Planned RT-08 and RT-09 (D39). An avatar with a menu in the
  corner of the dashboard and the settings (#1445, AC-01.9): 1309 / 1441.
- 2026-12-31: Its first checks after GitHub gave runners again (#1444): the button of the
  account menu is named by its content, as axe asks, and a test knows that the laser starts
  thick.
- 2026-12-30: Small fixes on `fix/index-expressions` (#1386): expressions of an
  index in the Tables list, the license in the website's structured data, and
  less work in each frame of a long answer (AI-03.4).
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
