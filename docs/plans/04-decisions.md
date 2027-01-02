# 04 - Decisions

Status: draft (2026-11-29)

Each decision lists the options and a recommendation. Mark it "Decided" with
the date once settled.

## D1. Project license

Options
- AGPL-3.0: anyone offering a modified version as a hosted service must
  publish their changes. Lets us reuse code from other AGPL projects with
  attribution.
- MIT or Apache-2.0: easier for companies to adopt, but allows closed hosted
  forks. We cannot copy AGPL code.

Recommendation: AGPL-3.0, unless wide commercial adoption matters more.

Status: decided 2026-11-29: AGPL-3.0. Replaced by D38 (Apache-2.0,
2026-12-30).

Consequences
- Code from other AGPL-3.0 projects may be reused, keeping their copyright
  notices and crediting them
- Dependencies must be AGPL-compatible (MIT, Apache-2.0, BSD, MPL-2.0 and
  similar are fine); check licenses when adding crates and npm packages
- Add the full license text as `LICENSE` at the repo root when the code
  repo is set up, plus a short notice in the README
- Server mode must offer its source to users (for example a "Source code"
  link in the app footer pointing to the repo), so modified deployments can
  easily comply

Open follow-up: a contributor license agreement (CLA) is only needed if we
might sell commercial licenses or relicense later. Decide before accepting
the first outside contribution.

## D2. Backend language

Decided 2026-11-29: Rust.

## D2a. Feature availability

Decided 2026-11-29: all features are available to every user. No plans, paid
tiers, seat limits, table limits, credits, watermarks or feature flags tied
to payment. Any limits (for example AI usage or public sign-up) are optional
instance settings an admin can turn on, off by default.

## D3. Rust backend building blocks

Candidates confirmed row by row (Status below); versions are pinned exactly when the server crate starts (SV-01).

| Concern | Candidate | Why |
| --- | --- | --- |
| HTTP framework | Axum on Tokio | Most used async web stack, good websocket support |
| Database access | SQLx | Compile-time checked SQL, supports SQLite and Postgres |
| Migrations | SQLx migrations | Same tool, runs at startup |
| Real-time sync | Operations in the server's order over a WebSocket (axum's `ws`), run by the core on both sides; not `yrs` | The core keeps the model's rules, which a merge does not know (D26) |
| SQL DDL parsing | sqlparser-rs, pinned exactly, behind our own statement splitter and a reader over its tokens, with token pre-passes for `AS IDENTITY (SEQUENCE NAME ...)` and two PostgreSQL forms 0.64.0 does not parse | Dialects for MySQL, PostgreSQL, SQL Server, SQLite. Spike #306: reads every diagram statement in 13 real MySQL and PostgreSQL dumps except that identity form (fixed by the pre-pass); a 1 MiB dump in 75 ms native |
| SQL formatting (TL-01) | Our own formatter in the core, over sqlparser's tokenizer (already a dependency, keeps comments as tokens), built into `import.wasm` beside the importers (`sql_format/`, built 2026-12-24; the importer's own scan finds statements and comments, sqlparser reads the code between them); decided 2026-12-19 (phase-2-criteria part 2) | sqlparser's `Display` drops comments and rewrites the text; the `sqlformat` crate (0.5.1, MIT or Apache-2.0, checked 2026-12-19) has indent, keyword case and widths, but not data type, function and identifier case, AND and OR placement or semicolon placement, which TL-01 lists. Its layout rules may be reused with its license notice |
| Auth | argon2 password hashing, session cookies, openidconnect crate for SSO | Standard, no external service |
| Sessions | Our own `sessions` table through SQLx: the cookie holds an opaque random token (32 bytes from the OS), the table only its SHA-256 hash, with the user, created, last used and expiry times | Works the same on SQLite and PostgreSQL behind one repository port, no session crate with its own schema; a leaked database holds no usable token; sign out everywhere is one delete by user |
| Sign-in rate limit | In memory in the auth service, keyed by client address and by email with client address | Needs the email as a key, which a per-route limiter does not give; the REST API counts with the same code (AP-10, D29), without a crate |
| Command line, settings and logs | clap (with environment variables), a TOML settings file read with serde, tracing with tracing-subscriber (text or JSON) | Standard in the Axum ecosystem; one settings struct gives the flags, the variables and the documented defaults |
| Serving frontend | Embed built assets in the binary (rust-embed or similar) | One binary, one Docker image |
| API docs | An OpenAPI 3.1 file written by hand and checked against the router and the real answers by tests; not `utoipa` | Covers AP-11; the reasons are in D29 |
| Image and PDF export | Frontend (browser) for images and the docs PDF (`09-core-interface.md`, `render.get`) | Rendering in the browser keeps static mode complete; the server renders nothing |

Status: decided 2026-12-12: HTTP framework (Axum on Tokio, as D17),
database access and migrations (SQLx; migrations run at startup from
`migrations/sqlite/` and `migrations/postgres/`; which databases is D6),
SQL DDL parsing (spike #306; WASM sizes confirmed by spike #307 in D10),
auth for Phase 1b (argon2id through the `argon2` crate at its defaults,
the OWASP minimum `m=19456, t=2, p=1`; session cookies), sessions, the
sign-in rate limit, command line, settings and logs, serving the frontend
(rust-embed) and image and PDF export (browser only). Decided by their
phase: real-time sync in Phase 3 (RT-01, D26, in place of SPIKE-05), SSO with
`openidconnect` and mail with `lettre` in Phase 3 (TM-08, SV-11, D25), API docs in Phase 4
(AP-11, D29, in place of utoipa). Every crate here is MIT or Apache-2.0, compatible with
AGPL-3.0.

Checked by spike #306 (2026-12-12, branch `spike/sqlparser-coverage`, never
merged; plan and findings in `archive/sqlparser-coverage/`): sqlparser
0.64.0 read the 13 SQL dumps the TypeScript importer is tested on (online
shop, five hosted database dumps, six real `mysqldump` and `pg_dump`
outputs). Statement by statement it parses 2610 of 2928; 310 of the 318
failures are statements a diagram does not need. The extracted tables,
columns, relationships, indexes, comments and enums match the TypeScript
importer by name on 12 of 13 dumps; Pagila loses one table and one index
to two PostgreSQL forms fixed on sqlparser's main after 0.64.0 (#2816,
#2820), where all 13 match every catalog count. The identity form
`ADD GENERATED ... AS IDENTITY (SEQUENCE NAME ...)` needs a token pre-pass
(proved on its 6 statements). A generated 1 MiB dump reads in 75 ms native
(the TypeScript importer: 53 ms on Bun); WASM speed is not measured
(verify). What CR-03 builds around it: its own statement splitter
(`DELIMITER`, psql meta commands, `COPY` data), tokenizing once; a reader
that resolves foreign keys at the end, reads MySQL prefix lengths
and table comments from table options, and slices expression text from
the source. Built in #681 (2026-12-13), the reader reads sqlparser's
tokens, not its AST, since the AST cannot give text back as written
(`DataType` has no span, `Display` rewrites it); sqlparser still decides
whether a statement can be read, and pre-passes add `STORED` to a
virtual generated column and drop the `ONLY` of `CREATE INDEX ... ON
ONLY`, so all 13 dumps give the TypeScript importer's payload; the first release after 0.64.0, pinned exactly and upgraded in
its own pull request that runs the 13 dumps (0.x: 19 breaking changes in
0.64.0); a time limit on the import worker (upstream #3000).

## D4. Shared core crate (native and WASM)

Idea: put the diagram model, DDL import, SQL and framework export, and schema
validation in one Rust crate. Compile it natively for the server (API, MCP,
imports) and to WASM for the browser (offline playground, instant
import and export without a round trip).

Pro: one implementation of the hardest logic, consistent results everywhere.
Con: WASM bundle size and build tooling to manage.

Recommendation: yes, design the core crate this way from the start.

Status: decided 2026-11-29 as a consequence of D10. Static mode has no
server, so import, export and validation must run in the browser. The core
crate avoids writing that logic twice (Rust and TypeScript).

## D5. Frontend framework and canvas library

Options
- Vue 3 + Vue Flow
- React + React Flow (xyflow), the most widely used node-graph library
- Svelte + Svelte Flow
- Custom SVG or canvas renderer (most control, most work)

Needs: viewport culling for large diagrams (CV-03), minimap, custom nodes for
tables with per-column handles, groups as parent nodes.

Status: decided 2026-11-29: Svelte 5 + Svelte Flow.

Why
- Lowest memory and fastest updates of the options with a mature diagram
  library: compiled, no virtual DOM, fine-grained reactivity (runes) so
  editing one column updates only that element
- Svelte Flow is built by the xyflow team (same as React Flow) on the shared
  `@xyflow/system` core: pan, zoom, minimap, edges, custom nodes, parent
  nodes for groups
- Smaller framework bundle, faster first load on GitHub Pages

Trade-offs accepted
- Smaller ecosystem and hiring pool than React
- Svelte Flow has fewer examples and add-ons than React Flow

Check: the canvas spike measures Svelte Flow against React Flow at 500,
2,000 and 5,000 tables before Phase 1 starts.

Checked by SPIKE-01 (2026-11-30, branch `spike/svelte-flow-scale`, see
D11): keep Svelte Flow (`@xyflow/svelte` 2.0.3), but only behind our
viewport subscription. On its own it fails past 500 tables (5,000 tables:
18 s load with a 12 s task, 5 to 21 fps panning in Chrome). Behind our
culling path it holds 107 to 120 fps on every pan, drag and lasso at 500,
2,000 and 5,000 tables in Chrome on a 120 Hz Apple M3, loads in 1 to 2.5 s
and keeps about 10 MB of heap. React Flow 13 on its own does better than
Svelte Flow on its own, but worse than our path (5,000 tables: 9 s load
with a 2.7 s task, 4 times the heap, 54 fps zoomed out against our 107),
so there is no case for switching.

## D6. App database

Recommendation: SQLite by default, Postgres optional (both through SQLx).

Status: decided 2026-12-12: SQLite by default and PostgreSQL optional,
both in Phase 1b (SV-07), both through SQLx behind the same repository
ports (D3). Reasons: SQLite needs no setup, so `docker run` with one volume
is a whole instance (SV-02.6); a team that already runs PostgreSQL can use
it; and adding a second database after instances hold data is harder than
keeping two from the first migration.

- Configuration: `DBTABLESKETCH_DATABASE_URL` (flag `--database-url`, key
  `database_url`). Not set: a SQLite file `dbtablesketch.sqlite3` in the
  data folder (`DBTABLESKETCH_DATA_DIR`), in WAL mode with a busy timeout
  and one writer connection. `postgres://` or `postgresql://`: PostgreSQL.
  `sqlite://<path>`: a SQLite file elsewhere.
  `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` (default 30) is how long startup
  waits for PostgreSQL.
- Migrations: one folder per database, `migrations/sqlite/` and
  `migrations/postgres/`, with the same versions and names (a test checks
  it), applied at startup. A database migrated by a newer version stops the
  older binary.
- Documents are stored as text in both databases, exactly as the editor
  sent them, not as PostgreSQL `jsonb`: the round trip is byte for byte and
  the server never queries inside a document (name, dialect and the list
  fields are copied into columns on save).
- CI: the server's repository and API tests run on SQLite, then once more
  against a PostgreSQL service container on the oldest major version
  PostgreSQL still supports (15 on 2026-12-12, verify), from one test list.
- Switching databases moves no data; a new database starts at setup.
  Moving an instance means copying its data folder (SQLite) or the
  PostgreSQL database.
- Email (decided with D6, 2026-12-12): no Phase 1b feature needs to send
  mail, so SMTP settings move to Phase 3 with invites and notifications,
  and password reset by email with them. In Phase 1b the operator resets a
  forgotten password with `dbtablesketch reset-password` (SV-04.15). How
  email works in Phase 3 is D25.
- Limits (2026-12-12): no per-user or per-instance limit settings in Phase
  1b. One safety bound on the request body, `DBTABLESKETCH_MAX_DIAGRAM_BYTES`
  (default 64 MiB, well above the largest supported diagram), answers 413
  (SV-05.8); it is not a feature limit.

## D7. Diagram storage model

Recommendation: one JSON document per diagram with a versioned schema.
Version history stores
document snapshots. A live document is this JSON plus the batches since it was
written (D26).

Status: decided 2026-11-29: one JSON document per diagram with a versioned
format (`format_version`, upgrade steps on open), exactly as specified in
`06-data-model.md` (UUIDv7 ids, `.dbts.json` files, viewport kept out of
the file); version history stores document snapshots. The real-time part
was decided 2026-12-25 (D26): the JSON document stays what is stored, with no
Yjs document beside it.

## D8. AI provider

Decided 2026-12-24 (owner): a provider trait in the backend with
OpenAI-compatible and Anthropic implementations; the instance admin
configures the endpoint and key. Off by default. Tests use a fake provider.
How it works is D32.

## D9. Project name

Status: decided 2026-11-29: DBTableSketch.

Availability checked 2026-11-29: free on crates.io, npm and GitHub;
dbtablesketch.com unregistered. Register the domain soon.

| Where | Name |
| --- | --- |
| Product | DBTableSketch |
| Repository | https://github.com/dbtablesketch/dbtablesketch |
| Static mode URL | https://dbtablesketch.com/app/, with the website at the root (the owner's domain, 2027-01-01, #1567; before it https://shibbir.me/dbtablesketch/, which redirects) |
| Rust crates | `dbtablesketch-core`, `dbtablesketch-server` |
| npm package (frontend) | `dbtablesketch` |
| Docker image | `ghcr.io/dbtablesketch/dbtablesketch` |
| Server binary | `dbtablesketch` (optional short alias `dbts`) |

Note: on its own domain the site is served at `/`. Without one, GitHub Pages
serves a project site under `/dbtablesketch/`, and every build takes its base
path from `PAGES_BASE_PATH`, so both work.

## D10. Deployment modes

Decided 2026-11-29: two modes from one frontend codebase.

Static mode
- Hosted on GitHub Pages (or any static host); no backend
- Frontend plus the core crate compiled to WASM
- Single user. The user opens or uploads a file (diagram JSON, SQL, DBML,
  Rails schema), edits it, and presses Save to keep it locally
- Save writes to browser storage (IndexedDB), so the diagram is there on the
  next visit. "Save to file" writes back to the opened file where the
  browser supports the File System Access API (Chrome, Edge), and downloads a
  file elsewhere (Firefox, Safari)
- Linked files (owner, 2026-12-02): in Chrome and Edge a diagram opened
  from or saved to a file stays linked to it (the file handle is kept in
  browser storage), and Save writes the linked file as well as browser
  storage, so the work is on disk and survives cleared browser data. The app
  asks the browser to keep its storage (`navigator.storage.persist()`).
  Firefox and Safari cannot write files from a web page; they keep Save to
  browser storage and Save to file as a download
- Doubles as the public demo and the no-account playground

Server mode
- Self-hosted Rust binary or Docker image, frontend embedded
- Adds accounts, teams, server storage, sharing, real-time, discussions,
  proposals, REST API, MCP

How the frontend supports both
- A storage interface with two implementations: browser storage (static)
  and server API (server). Chosen at build time or detected at startup
- Server-only UI (share dialog, team menus, discussions, API tokens) hidden
  in static mode
- Static build uses hash routes or a `404.html` fallback for GitHub Pages
- Single-threaded WASM only, since GitHub Pages cannot send the headers
  multi-threaded WASM needs

GitHub Pages hosting details (https://dbtablesketch.com/)
- The `.wasm` files ship in the same build folder as the JS and CSS
- Deploy with a GitHub Actions workflow (build Rust to WASM, build the
  Svelte app, upload, deploy-pages). This skips Jekyll; if a branch deploy is
  ever used instead, add a `.nojekyll` file, or Jekyll drops folders that
  start with `_` (such as SvelteKit's `_app`)
- Build with the base path `/app`; load WASM and worker files by
  relative URL (`new URL('./x.wasm', import.meta.url)`) so they work under
  any base path
- Load WASM on the page with `WebAssembly.compileStreaming` and post the
  compiled modules to the workers (CR-04 D22), which needs the
  `application/wasm` content type (GitHub Pages sends it, spike #307; the
  first deploy of a real `.wasm` checks it with `curl -I`)
- Content-hashed file names, because Pages caching cannot be configured
- Keep WASM small: build with `[profile.wasm-release]` (inherits
  `release`; `opt-level = "z"` (2 for `dbml.wasm`, which code mode waits for
  after every pause: 51,000 bytes more, more than twice as fast), `lto`, `codegen-units = 1`,
  `panic = "abort"`, `strip`) and no `wasm-opt`, which makes the served
  file 6% to 12% larger (spike #307). GitHub Pages serves `.wasm` as
  `application/wasm` with gzip (about level 9) and Cloudflare in front of
  it keeps that gzip, so sizes and budgets are gzip level 9 (checked
  2026-12-12, spike #307). sqlparser with `std` only (no
  `recursive-protection`, which does not protect WebAssembly);
  `wasm-bindgen` crate and CLI at the same exact version (0.2.130 on
  2026-12-12; CI downloads the CLI's release binary and checks its
  sha256); `targets = ["wasm32-unknown-unknown"]` in
  `rust-toolchain.toml`
- Limits: 100 MB per file, 1 GB per site; our WASM target is about 2 MB

Per-feature mode availability: see `03-feature-scope.md`.

## D11. Rendering and large diagrams

Goal: load diagrams as large as the user's browser allows, while staying
smooth.

Approach (recommended, open)
- Hybrid: Svelte 5 for panels and forms, Svelte Flow for the canvas, Rust
  core in WASM for all heavy logic
- WASM runs in a Web Worker so imports, layout and validation never freeze
  the UI
- WASM is split into four modules (two until 2026-12-23): `core.wasm`
  (model, validation, layout, search, and the export of our own file and
  DBML), `import.wasm` (the SQL and Rails parsers), `dbml.wasm` (the DBML
  parser) and `export.wasm` (every other export the core writes). The first
  split (decided 2026-11-29): `core.wasm` loads at startup; `import.wasm`
  is prefetched in the background right after
  the page loads, so first load is fast and the first import has no delay.
  Confirmed by spike #307 (2026-12-12, branch `spike/wasm-bundle-size`,
  never merged; plan and findings in `archive/wasm-bundle-size/`):
  `import.wasm` is about 530 KB gzip and `core.wasm` an estimated 230 to
  690 KB, so the split keeps 43% to 70% of the WASM off startup for at
  most about 24 KB of duplicated runtime. `import.wasm` is fetched and
  compiled at low priority once the editor is idle (not under
  Save-Data); an import waits for it if it is not there yet. It runs in
  its own instance, so a parser that fails hard (a stack overflow on a
  very long expression, `RangeError`, seen in every WebAssembly build)
  is replaced from the compiled module without touching the document.
  `import.wasm` keeps the SQL and Rails parsers
- The DBML parser is a third module, `dbml.wasm` (decided 2026-12-23, #129;
  before that it was planned in `core.wasm`, spike #308): it fits neither
  budget. The import worker runs it beside `import.wasm`; it is fetched when
  the first DBML text is read, never at startup or at idle, and code mode
  (D15) reads the open diagram's text with it, in the same worker. So a first DBML import
  needs the network. `core.wasm` only recognizes a DBML text. Its budget,
  `dbmlGzipBytes`, is its size on CI plus 5%
- The exports are a fourth module, `export.wasm` (decided 2026-12-24, #964;
  for a day before that `import.wasm` wrote the framework exports, #137):
  SQL, Markdown for AI, Laravel migrations, Laravel Blueprint and AdonisJS
  migrations, and every
  export that comes after them. They are asked for in the export dialog
  alone, while `core.wasm` loads before anything shows and has to keep room
  for what is used there. `core.wasm` keeps our own file and DBML, which
  copying writes too, lists every format and checks each request. The import
  worker runs `export.wasm` beside `import.wasm`, on the open document as
  compact JSON, and makes the instance at the first export. It is fetched at
  idle after `import.wasm`, so exports work offline; under Save-Data it is
  fetched when the export dialog opens. Its budget, `exportGzipBytes`, is its
  size on CI plus 5%
- The build for a server has a fifth module, `live-core.wasm`, in place of
  `core.wasm` (decided 2026-12-28, #173): the same core with live editing
  (D26), 68 KB gzip more, which the static app would load and could never
  run. No build has both. Its budget, `liveCoreGzipBytes`, is its size plus
  about 10%
- The full diagram model lives in WASM memory; the UI receives only what is
  on screen, so the model is not duplicated in JS
- Viewport culling: only tables in view are rendered (CV-03)
- Level of detail, three levels: full tables, then name plus key columns,
  then name-only boxes as the user zooms out (about 50% and 25%; tuned in
  SPIKE-01); relationship labels hidden at the lowest level
- Virtualized lists for the table sidebar and search results (`virtua`)
- Imports processed in chunks with progress
- Canvas code behind an interface, so a GPU renderer (WebGL or WebGPU) can
  replace Svelte Flow later for very large diagrams without rewriting the
  rest

Not chosen
- UI written fully in Rust (Leptos, Dioxus, Yew): DOM updates still go
  through JS, so no faster for this UI, and no diagram library like React Flow
- GPU-only UI from day one (egui, wgpu): fastest, but text input, forms,
  accessibility and IME all have to be built by hand

Performance targets (confirmed by SPIKE-01 for the canvas, 2026-11-30)
- 60 fps pan, zoom and drag at 500 tables; usable (30 fps or more) at 2,000
- 1 MB SQL dump imports in under 1 second without blocking the UI
- Auto layout of 200 tables in under 500 ms
- WASM under 2 MB gzip for all four modules of the static app together; spike #307 estimated
  760 KB to 1.22 MB (38% to 61%) for `core.wasm` and `import.wasm`. CI budgets in a `wasm` block of
  `performance-budgets.json` (`coreGzipBytes`, `importGzipBytes` and
  `totalGzipBytes` for the two, set from the first real build plus about
  10%; `dbmlGzipBytes` and `exportGzipBytes`, size plus 5%; PF-03.2)

SPIKE-01 results (2026-11-30, branch `spike/svelte-flow-scale`, numbers
and how to reproduce them in its `docs/plans/progress/canvas-spike.md`;
Chrome 158 on a 120 Hz Apple M3, and headless Chromium):
- The canvas targets hold behind the viewport subscription: 500 tables 118
  to 120 fps on pans and 101 on a full zoom sweep; 2,000 tables 111 to 120
  on pans and 73 on the zoom sweep; 5,000 tables 107 to 120 on pans
- Level of detail cut-offs stay at 50% and 25%: each level is clean (no
  task over 50 ms, 113 fps or more) down to its cut-off and starts to fail
  one step below it (full at 40%, keys at 20%); name-only boxes are clean
  down to 15% and fail from 10%
- Open point: below about 12% zoom on big diagrams (1,000 to 2,900
  name-only boxes at 5,000 tables) the canvas drops to 24 to 52 fps with
  130 to 310 ms tasks. Proposed: a fourth way of drawing there, tables as
  plain colored rectangles on one `<canvas>` drawn from the light index
  (like the minimap), with Svelte Flow holding no table nodes (verify; not
  built or measured)
- Frames are main-thread DOM work, so WASM does not change frame rate. The
  temporary TypeScript core's `viewport.set` grows with the square of the
  table count (50 to 340 ms round trips at 5,000 tables); the Rust core
  needs an id map and a spatial index, with a suggested budget of 16 ms
  for `viewport.set` at 5,000 tables (verify once it exists)
- Not yet measured: Firefox and Safari, 60 Hz or older laptops, CI runners,
  and edits arriving during a gesture

Drawing below about 12% zoom (decided 2026-12-10, owner): the spike's
proposal. Below 15% zoom with 500 or more tables in view (measured on
the real canvas, 2026-12-10, `docs/plans/archive/low-zoom-drawing/measurements.md`),
tables are drawn as plain colored rectangles on one `<canvas>` from the
light index (like the minimap), and Svelte Flow holds no table nodes.
The cut-off and the table count are kept in the budgets file (and
`canvas-geometry.ts`); built in #529; diagrams the size of the design preview's
samples never switch, so the preview and the real canvas stay alike.
Criterion PF-01.6.

Status: decided 2026-12-10. The spike confirmed the approach and the
cut-offs, and the owner chose the drawing below about 12% zoom. The
import, layout and bundle targets wait for the Rust core.

## D12. Memory and performance monitor

Decided 2026-11-29 (feature); details decided 2026-12-10 (owner). On by default
since 2027-01-02 (owner); off by default before.

A panel (on by default, turned off in View) that shows how much
the browser is using, so users know how close they are to their limit.

What it shows and where the numbers come from

| Metric | Source | Browsers |
| --- | --- | --- |
| WASM memory used by the diagram model | `WebAssembly.Memory` buffer size | all |
| JS heap used and heap limit | `performance.memory` (non-standard) | Chromium only |
| Approximate device RAM | `navigator.deviceMemory` (rounded, capped) | Chromium only |
| Local storage used and quota | `navigator.storage.estimate()` | all modern |
| Frame rate while panning and zooming | `requestAnimationFrame` timing | all |
| Diagram size: tables, columns, relationships, rendered nodes | our own counters | all |

Behavior
- Shows "not available in this browser" for metrics the browser does not
  expose (Firefox and Safari have no JS heap API)
- Warns when memory or storage passes a threshold (for example 80% of the
  known limit), and suggests the zoomed-out simple view, collapsing tables
  or saving to file
- Works in both static and server mode
- More precise memory measurement
  (`performance.measureUserAgentSpecificMemory()`) needs cross-origin
  isolation headers, which GitHub Pages cannot send; possible in server mode
  later

Limits to keep in mind
- WASM memory is capped at 4 GB per module with 32-bit WASM; browsers may
  allow less on some devices (verify current limits per browser)

On by default (owner, 2027-01-02)
- Everybody sees the summary at once, and View > Memory and performance turns
  it off for good. The choice is kept under a new name
  (`isMemorySummaryShown`): the old one (`isMemoryPanelShown`) was stored as
  off for everybody who changed any other part of the layout, so it says
  nothing and is not read
- It costs nothing while nobody does anything: after one second without input
  or change there is no timer, no frame and no question to the core, and none
  in a tab in the background. Reason: a frame loop that never rests makes an
  idle page draw 60 times a second
- The status bar shows it from 768 px on. Below that the other parts need the
  room, and nothing is measured. While presenting there is no status bar, so
  nothing is measured either

Where it shows and how it warns (owner, 2026-12-10)
- When turned on, the status bar shows a short summary (core memory and
  frame rate); clicking it opens a popover with every metric above. It
  is not a right panel tab or a canvas overlay. The design preview has no
  panel, so it is built on the real editor only.
- Warning: when memory or storage passes 80% of a known limit, the
  status bar summary turns amber, and one toast per session suggests the
  simpler view or Save to file.

Status: decided 2026-12-10

## D13. UI component library (Svelte)

Options
- shadcn-svelte: Svelte port of shadcn/ui, built on Bits UI (accessible
  headless primitives) and Tailwind CSS. Components are copied into our repo,
  so we own the code and only ship what we use. MIT
- Bits UI directly: headless primitives only, we style everything. MIT
- Skeleton: full themed design system on Tailwind. MIT
- Flowbite Svelte: Tailwind component set. MIT

Recommendation: shadcn-svelte + Tailwind CSS + Bits UI, icons from Lucide.
- Lightweight: no large runtime library, unused components are not shipped
- Accessible: keyboard navigation, focus handling and ARIA from Bits UI
- Covers what our inventory needs out of the box: command palette (NV-03)
  via Command; right-click menu (SE-05) via Context Menu; File / Edit menus
  (NV-05) via Menubar; data type picker (CO-03) via Combobox; import, export
  and share dialogs via Dialog; resizable left and right panels via
  Resizable; undo and status notifications via Sonner toasts; tooltips,
  tabs, popovers, dropdowns
- Dark mode through CSS variables, which Svelte Flow theming also uses
- All MIT or ISC, compatible with AGPL-3.0

Still needed beyond the library: color swatches for tables, groups and
notes; the virtualized list library is `virtua` (decided 2026-11-29).

Status: decided 2026-11-29: shadcn-svelte + Tailwind CSS + Bits UI, Lucide
icons.

## D15. Code mode (DBML editor)

Decided 2026-11-29: users can write the schema as DBML in a code editor
with a live diagram beside it, alongside canvas editing.
Built in Phase 2 (confirmed 2026-11-29), after the Phase 1 canvas editor.
Details in `05-code-mode.md`.

Decided (the parser 2026-12-19 by spike #308; the rest 2026-12-19 by
phase-2-criteria part 8, criteria CM-01 to CM-12 in
`acceptance/04-code-mode.md`)
- The core's diagram model is the single source of truth; code and canvas
  are two views of it, synced both ways through a lossless DBML syntax tree
  that keeps comments and formatting
- Code editor: CodeMirror 6 with a Lezer grammar for highlighting (light,
  MIT); not Monaco (heavy). The Lezer grammar is a separate, JavaScript
  side grammar for colors and folding only
- DBML parser: our own lossless parser in `dbtablesketch-core`
  (`crates/dbtablesketch-core/src/dbml/`, next to `write_dbml.rs`), on
  `logos` (lexer) and `rowan` (lossless tree; `cstree` as the fallback),
  all MIT OR Apache-2.0, in `dbml.wasm` (D11); not the `dbml-rs` crate, which
  is a reference only with `@dbml/core` (decided 2026-12-19, spike #308,
  `archive/dbml-rs-spike/findings.md`). `dbml-rs` 1.0.1 parsed 40 of 53
  Phase 2 constructs (no `?` sides, Records, Checks block, index sort
  order, named sticky notes), keeps no comments or whitespace, stops at
  the first error with no tree, its checker is quadratic in refs (2.2 s
  on 2,000 tables in WebAssembly) and panics on a valid file, and it adds
  75 to 102 KB gzip, over `coreGzipBytes`. `logos` and `rowan` add 13 KB
  gzip and build the lossless tokens and tree of 2,000 tables in about
  20 ms in WebAssembly. Layers: a lexer that never fails, a recursive
  descent parser into a `rowan` tree with error recovery at block
  boundaries and trivia attached to their node, a typed AST over the
  tree, the mapping to the model (ids matched by qualified name) with the
  checks as validation rules, and minimal text edits for canvas changes,
  new text written by `write_dbml.rs`. A full re-parse on every pause to
  start with; `rowan` allows re-parsing one block later
- The user's DBML text is part of the document: a top-level `dbml_text`
  (string or null, format version 7, `06-data-model.md`), null until the
  first edit in the code editor and then kept by every change, so
  comments and formatting survive a save and reload. The schema stays the
  source of truth: a `dbml_text` that reads to another schema is written
  again by the writer on open, with a warning (CM-03.7). Compare (VH-05)
  and the schema checks ignore it, as they ignore layout
- Sync timing and safety: the diagram follows the code after a 300 ms
  pause, one `dbml.edit` and one undo step per pause (CM-03.5). Ids are
  matched by qualified name, and an object renamed in place keeps its id
  (CM-03.4). While the code has errors the diagram keeps its last valid
  state and schema commands on the canvas are disabled (CM-04.7, CM-05.5);
  only what the model cannot hold is an error, other problems stay in the
  Issues panel (CM-05.3). A `Project` block's `database_type` is read on
  open and import only, never applied while typing (CM-03.8)
- Budgets: the parser is in `dbml.wasm`, with a budget of its own (D11,
  2026-12-23), so `core.wasm` grows only by what code mode does to the
  document (31,000 bytes, 2026-12-24); CodeMirror and the Lezer grammar are a lazily loaded chunk
  with its own `codeEditor` budget, so the canvas's startup bundle does not
  grow (CM-01.4); a new `dbmlSync` budget times a full re-parse and
  mapping of 2,000 generated tables in Chrome, never above the 300 ms
  pause (CM-03.6)

## D16. Landing page and docs site

Decided 2026-11-29: build a landing page and a docs site, hosted on GitHub
Pages with the static mode app (`/`, `/docs/`, `/app/`). Details in
`07-site.md`.

Decided 2026-11-29: follow the SendMock project's website setup
(`https://github.com/shibbirweb/sendmock`), built with Svelte instead of
React: SvelteKit (`adapter-static`) + mdsvex docs + Pagefind search, Tailwind
CSS v4 + shadcn-svelte, Svelte ports of Magic UI (or in-house) animations on
the landing page, Bun, docs source in `docs/wiki/`, versioned builds (`/`,
`/next/`, `/vX.Y/`), `llms.txt`, Install with AI, Playwright + axe +
Lighthouse tests. Shared Svelte components live in `packages/ui`. The static
mode app is served at `/app/`.

Changed 2026-11-30 (owner): the website uses React and Next.js exactly as
SendMock does, so the landing page and docs look and work like SendMock's:
Next.js static export (`output: "export"`, `trailingSlash: true`, base path
from `NEXT_PUBLIC_BASE_PATH`), Fumadocs (core, MDX, UI) for the docs layout
and its built-in static search (instead of mdsvex and Pagefind), shadcn/ui
and Magic UI components on the landing page, Tailwind CSS v4, Lucide. Still
Bun only (`bun --bun next build`), one `bun.lock`, docs in `docs/wiki/`.
The app stays Svelte (`apps/web`), so `packages/ui` is the app's alone and
the landing page cannot reuse Svelte app pieces directly (a live mini
diagram would be an embedded `/app/` page instead). Reason: the first
SvelteKit website (W9) needed its own docs layout and landing components
rebuilt by hand, while SendMock's already exist and are proven.

Decided 2026-11-30 (owner): the same stack as SendMock, but not its look.
DBTableSketch has its own design taken from its subject, database tables on
a canvas grid: a blueprint palette (blue lines on paper in light mode, on
navy in dark mode), amber for primary keys, graph-paper grid backgrounds,
table cards with typed columns and relationship lines with crow's feet, the
roadmap and project facts shown as data grids and records, SQL lines as
section labels, Space Grotesk for headings, Inter for text and JetBrains
Mono for table and type labels (served from the site through `next/font`,
no requests to Google). No Magic UI components.

Decided 2026-12-03 (owner): user docs are written for the first stable
release (1.0.0), covering every feature then, so users can use the app to
its full potential. The pages live today stay as they are; until 1.0.0,
feature pull requests do not change `docs/wiki/`, since the app keeps
changing and rewriting docs each time costs effort for nothing (WS-03.4).
The changelog is still updated with every user-visible change.

## D17. Architecture and design patterns

Decided 2026-11-29: layered architecture with ports and adapters, as is
standard for Axum (research and sources in `10-architecture.md`): a pure
core crate as the domain, per-feature server modules (routes, handlers,
service, repository trait), infrastructure adapters, `AppState` with
`Arc<dyn Trait>` read through `State`, one `AppError: IntoResponse` edge,
and the folder structure in `10-architecture.md`. Server framework: Axum on
Tokio (D3).

## D18. JavaScript runtime and package manager

Decided 2026-11-29: Bun for everything JavaScript and TypeScript, as in
SendMock.

- Package manager: `bun install`, one `bun.lock`, Bun workspaces
  (`apps/web`, `website`, `packages/*`); no npm, pnpm or yarn lockfiles
- Scripts and tooling: `bun run`, repository scripts written in TypeScript
  and run with Bun (`scripts/roadmap`, `scripts/version.ts`,
  `scripts/acceptance.ts`)
- Tests: `bun test` for scripts and plain TypeScript modules; Vitest for
  Svelte components (it understands `.svelte` files through Vite);
  Playwright for end-to-end tests, all started through `bun run`
- CI installs Bun with `oven-sh/setup-bun`; Node is not required

## D14. Build order

Decided 2026-11-29: build the UI first.

How
1. UI shell: layout, menu bar, left and right panels, toolbar, theme, dark
   mode, shortcuts, command palette
2. Canvas and editor: tables, columns, indexes, relationships, groups, notes,
   selection, undo, on Svelte Flow
3. Temporary core in TypeScript behind the same interface the Rust core will
   use, so the UI is usable before the WASM core exists
4. Rust core crate compiled to WASM, swapped in behind that interface
5. Server mode after static mode works

Rule that keeps step 4 painless: the core interface is async and
message-based from day one (requests in, changes out), exactly as it will be
when the core runs in a Web Worker. UI code never reads or mutates the model
directly.

## D19. Cloud storage in static mode

Decided 2026-12-02 (owner): static mode can also open and save diagrams in
the user's own cloud storage, as opt-in features after the first stable
release (Phase 5, owner 2026-12-02). Until then, Phase 1 covers the same need with linked files (PG-09.5 to
PG-09.8): a linked file inside a folder synced by a cloud provider's
desktop app is uploaded by that app on every Save (the stable docs explain
it, WS-03.4).

What
- The Save as dialog (PG-11, Phase 1, D20) gains the connected cloud
  providers as more places to save
- Providers, each a `StorageAdapter` in a provider registry, never a
  growing `match` (D17): Google Drive (PG-12), OneDrive and SharePoint for
  personal and work accounts (PG-13), Dropbox (PG-14), GitHub (PG-15, a
  file in a repository, saved as a commit)
- A diagram opened from or saved to a provider stays linked to that file,
  like a linked file on disk: Save writes it back, and a file changed
  elsewhere is never overwritten silently
- Opt-in and configurable (PG-16): a provider shows only when the build or
  the instance has its client id, and its scripts load only after the user
  picks it. Static mode still never calls any other server until the user
  connects a provider (PG-10.2). Self-hosters register their own client
  ids; server mode can offer the same providers

How (verify each before building)
- Everything runs in the browser: the user signs in to the provider in a
  popup and the diagram goes straight from the browser to the provider;
  no server of ours sees it or the sign-in token
- Google Drive: Google Identity Services token sign-in and the Google
  Picker, with the `drive.file` scope (only files the app created or the
  user picked); browser tokens last about an hour with no refresh token,
  so a later Save may ask to sign in again (verify)
- OneDrive and SharePoint: a Microsoft app registration, MSAL.js sign-in
  with PKCE and the OneDrive file picker (verify)
- Dropbox: sign-in with PKCE in the browser and Dropbox's chooser (verify)
- GitHub: its sign-in exchanges a code for a token with a secret and no
  CORS, so a static app needs either a small token exchange service or a
  fine-grained personal access token pasted by the user (verify)

Owner setup before building
- A Google Cloud project with an OAuth consent screen, a Microsoft Entra
  app registration (publisher verification), a Dropbox app and a GitHub
  OAuth app, each allowing the app's address (`shibbir.me`)
- Provider review: a privacy policy page on the website and proof of the
  domain; Google and Microsoft may take weeks, so start early (verify)

Sources
- Google Drive API scopes and Google Picker documentation
  (developers.google.com/drive), Microsoft identity platform and OneDrive
  file picker documentation (learn.microsoft.com), Dropbox OAuth guide
  (developers.dropbox.com), GitHub OAuth apps documentation
  (docs.github.com); none checked yet (verify)

## D20. Saving in static mode before the stable release

Decided 2026-12-03 (owner): the stable release offers saving to the
browser and to files on this device through one Save as dialog, with the
features below. Cloud places join the same dialog after the stable release
(D19). Every new window, menu item and status is added to the design
preview first and shown to the owner.

Phase 1, with linked files (PG-08.8, PG-09.5 to PG-09.8)
- Save as dialog (PG-11): file name, format and where (This device as a
  linked file, Browser, or Download where files cannot be written); the
  place used last is selected next time
- Save status in the top bar (PG-11.3): unsaved changes or all saved, and
  where; a click saves, or opens Save as for a diagram never saved
- First visit (PG-11.4): no question before the app is seen (owner,
  2027-01-02, #1620). This replaces D5 of the saving plan, where a window asked
  where new diagrams are saved. Without a choice a new diagram opens unsaved,
  its work is kept as a recovery draft, and the first Save opens Save as, which
  asks where. Preferences keeps where new diagrams are saved. Until its first
  change the tab's session remembers such a diagram when the page is left, not
  a recovery draft, so a reload opens it and nothing lists it (PG-08.12)
- Autosave (PG-17): a diagram saved to the browser or a linked file saves
  about a second after editing stops and at least every 20 seconds while
  editing goes on; on by default, switched off in the File menu. It never
  asks for file permission by itself and never overwrites a file changed
  on disk
- Permission on the click (PG-09.9): Save asks for the file's write
  permission first, before serializing, because the browser only shows the
  prompt during the click; the recovery draft stays until the file is
  written
- The app opens at its start page and opens no diagram by itself (PG-08.10,
  owner 2026-12-30; before, it reopened the last one, PG-08.9); Open offers This device and
  Browser, asks this window or a new window when there are unsaved
  changes, and Shift+drop opens a file in a new tab (PG-09.10)

Phase 4b, before 1.0.0 (criteria and details: D33)
- Install the app (PG-18): a progressive web app with a service worker
  that caches the app, so it starts and works with no network; browser
  storage and linked files keep working offline
- Merge changes made elsewhere (PG-19): when a linked file changed on disk
  or another tab saved the same diagram, the core merges both sets of
  changes object by object and asks only about objects changed on both
  sides, instead of choosing one whole version (PG-09.7 asks today)
- Lock a diagram (DM-12): a Locked setting stored in the file makes it
  read-only for everyone who opens it until unlocked; View > Read-only
  makes only this tab read-only; a lock icon next to the save status turns
  either off
- Editable images (EX-13): PNG export can carry the `.dbts.json` text in a
  PNG text chunk and SVG export in a metadata element ("Include the
  diagram", on by default for these formats); opening or dropping such an
  image opens the diagram, and a plain image is refused with a message
- Diagram HTML file (EX-14): a small HTML file holding the diagram that
  opens `/app/` with it when double-clicked, for sharing without an
  account
- Version history for static mode stays with VH (Phase 2)


## D21. Sharing links and embeds

Decided 2026-12-19 (phase-2-criteria part 5), server mode only; static
mode shares a snapshot link (PG-07). Criteria: SH-01 to SH-04 in
`acceptance/05-sharing-teams.md`.

- A public diagram is read through a share id, never through its diagram
  id: the shared view is `/s/<share id>` (docs at `/s/<share id>/docs`),
  the embed `/embed/<share id>` (and `/embed/<share id>/docs`), and the
  API `GET /api/shared/{share_id}`. `/d/<id>` and `/api/diagrams/` keep
  their guards exactly (SV-04.14, SV-06.6), so making a diagram public
  opens nothing else
- The share id is 16 random bytes as 22 URL-safe characters (not a
  UUIDv7, whose first half is a timestamp). Making a diagram private drops
  it; making it public again, or New link, gives a new one, so old links
  and embeds stop working. A wrong, old or malformed share id answers the
  same 404
- Embeds and the shared view pick up saves by asking
  `GET /api/shared/{share_id}` every 30 seconds while visible and at once
  when shown again, with `If-None-Match`, answered 304 while unchanged.
  Live updates without a save come with real-time (RT-01, Phase 3)
- Framing: `/embed/` pages send `Content-Security-Policy: frame-ancestors *`
  and no `X-Frame-Options`, so any site can embed them; every other page
  sends `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`, so the
  editor, the shared view and sign-in cannot be framed by another site.
  The embed makes no request that needs a session
- Shared pages and answers send `X-Robots-Tag: noindex`: anyone with the
  link can view, but search engines do not list it
- README and pull request images: the server draws nothing, so the editor
  writes a PNG of the whole diagram (EX-07's writer) when a public diagram
  is saved and uploads it; the server serves it at
  `/api/shared/<share id>/image.png`. PNG, not SVG, because an uploaded
  SVG opened from our origin could run script

## D22. Playground and snapshot links

Decided 2026-12-19 (phase-2-criteria part 6). Criteria: PG-01 to PG-07 in
`acceptance/02-diagrams-and-storage.md`. Static mode is the playground
already (Phase 1); Phase 2 adds it to server mode and adds links.

- Server mode serves the static build's diagram list and editor at
  `/draw` and `/draw/d/<id>` without signing in (a new exception to
  SV-04.14). Its diagrams live in browser storage and save as static mode
  saves (PG-11, PG-17); nothing goes to the server unless the user shares
  a snapshot or saves to an account
- Instance settings, each with its limit off by default: `playground_open`
  (on), `playground_table_cap` (none) and `snapshot_expiry` (off). The
  signed-out pages read `GET /api/playground` (`open`, `table_cap`), a new
  endpoint, so `GET /api/instance/public` keeps SV-05.7's answer
- The table cap is checked in the browser on every action that adds
  tables and on the server when a snapshot is made (`422 table_cap`); the
  playground never saves to the server, so the browser check is the one
  that matters there
- Save to account (PG-03) sends the browser diagram to `POST
  /api/diagrams` under its own id (a new id on 409), then removes it from
  browser storage. Choosing a team waits for teams (Phase 3, DM-06)
- Links (PG-04): `#ddl=`, `#dbml=`, `#gh=` and `#patch=`, with `?driver=`,
  read in the browser; the hash is removed once read, so a reload opens no
  second diagram. A link always opens a new diagram: a browser diagram not
  saved yet in static mode and on `/draw`, a draft on a server's `/` for a
  signed-in user (created on the server by its first Save), and on `/draw`
  for a signed-out one
- `#patch=` holds `{ "ops": [...] }`, the core's own `apply` operations
  (`09-core-interface.md`), with ids chosen by the link; the core replaces
  them with new ids and keeps the references, and tables without a
  position are laid out. No second patch language: the published contract
  (AL-03, Phase 4) describes this one
- Snapshot links (PG-07) share a frozen copy. Static mode:
  `#snapshot=<data>`, the `.dbts.json` compressed with `deflate-raw`
  (the browser's `CompressionStream`) in base64url, up to 64000
  characters; a larger diagram is sent as a file (Save as > Download).
  The limit keeps links inside what browsers take (looked up 2026-12-25:
  Safari stops at about 80,000 characters, Firefox shows addresses up to
  65,536 and Chrome opens about 2 MB; chat apps vary (verify)). Server mode: `POST /api/snapshots`
  without a session stores the document under a snapshot id (16 random
  bytes, 22 URL-safe characters, as D21's share id) and the link is
  `/snapshot/<snapshot id>`, a read-only view with Open a copy. A snapshot
  never changes; `noindex` and not frameable, as D21's shared pages
- Anonymous snapshots are guarded by the core reading the document
  (`422 invalid_document`), SV-05.8's body limit and 30 snapshots an hour
  per client address (`429`, SV-04.12's address). With `snapshot_expiry`
  on, a snapshot never opened expires after 30 days and each opening moves
  its expiry to a year later; an expired one answers 410 and its document
  is deleted. Expiry dates are stored from the start, so turning the
  setting on applies to old snapshots too
- With an account, the live link is SH-02.3's `/s/<share id>`; the editor
  on `/d/<id>` has no snapshot link

## D23. Version history

Decided 2026-12-19 (phase-2-criteria part 7). Criteria: VH-01 to VH-06 and
VH-08 in `acceptance/02-diagrams-and-storage.md`, NV-04 and NV-08 in
`acceptance/01-canvas-editor.md`.

- A version is a named copy of a saved document with an optional note
  (name 1 to 100 characters, note up to 2000), a UUIDv7 `version_id` and
  the time it was tagged; server mode adds the revision it was tagged from
  and its author. It is never pruned and never changed: saving and
  autosave leave it alone, and only Delete version or deleting the diagram
  removes it. SV-06's revisions are a separate thing the user never sees
- Static mode, and the playground on `/draw`, keep versions in browser
  storage beside the diagram; files, downloads and snapshot links carry
  the current diagram only. Server mode keeps them on the server:
  `POST`, `GET` (list, then one document) and `DELETE` under
  `/api/diagrams/{diagram_id}/versions`. Tagging saves first, then the
  server copies its own stored document of that revision, so no second
  document is uploaded
- Tagging lives in File > Tag a version, the History panel and the
  command palette: the app has no Save dropdown (the save status is a
  button, PG-11.3), so the inventory's "Save dropdown" is reworded
- A version opens read-only at `/d/<id>/versions/<version id>` in a new
  tab, with no tab lock. Restore replaces the open document as one undo
  step and saves at once (a new revision in server mode); its dialog
  offers to tag the current diagram first ("Before restoring <name>"), on
  by default, so a restore never loses work. Stored versions are read
  through the format's upgrade steps and never rewritten
- Compare uses the core's `diff` (`09-core-interface.md`): objects match
  by id, so a rename is a change; layout alone (position, size, color,
  collapsed) is not a change. Compare mode draws it on the canvas (VH-05)
  and as a two-column list (VH-08) from the same result
- A public diagram's versions are read through the share id (D21):
  `/api/shared/{share_id}/versions` gives names and dates only, never
  notes, authors or revisions
- The right panel holds Issues and History as tabs, one at a time;
  Discussions, Proposals and AI chat join it in Phases 3 and 4 (NV-04).
  NV-08 in Phase 2 is switching between diagrams (File > Switch diagram
  and the command palette); its help docs search is NV-12
  (Phase 4b, D33)

## D24. Teams and access

Decided 2026-12-25 (phase-3-criteria part 1), server mode only. Criteria:
TM-01 to TM-07 and SH-05 in `acceptance/05-sharing-teams.md`, DM-02 and
DM-06 in `acceptance/02-diagrams-and-storage.md`, SV-10 in
`acceptance/07-platform.md`. The tables are in `06-data-model.md`.

**Where a diagram lives.** A diagram is in exactly one place: one person's
own diagrams (Personal) or one team. A personal diagram belongs to that
person; a team's diagram belongs to the team, and its creator is only a
name on it, so it stays when they leave.

**Levels.** A person has one level on a diagram: none, view, comment, edit
or admin, each including the ones before it. It is the highest one that any
of these gives:

| Source | Level |
| --- | --- |
| Being the owner of a personal diagram | admin |
| Being an owner or admin of the diagram's team | admin |
| A grant to a user group the person is in (TM-05) | view, comment, edit or admin |
| A direct grant to a team member (TM-04), also the one its creator gets | view, comment, edit or admin |
| A guest's grant (TM-06) | view or comment |
| The instance admin role, a public link, or a team membership by itself | none |

- The highest wins, and nothing takes a level away, so there is no "deny".
  Reason: one rule a person can work out by reading the list, where the
  order of the entries never matters
- A public link gives no level: it opens the shared view under the share id
  (D21) and nothing under the diagram id
- The instance admin manages accounts (SV-10) and gets no access to
  anybody's diagrams or teams by it. Reason: whoever runs the server can
  read its database, but the app should not make reading other people's
  work a click

**The rights matrix, diagrams.** "404" is `not_found`, the same body as an
id that does not exist; "403" is `forbidden`. A person who may not know the
diagram exists gets 404, one who can open it but not do this gets 403.
Without a session every row answers 401 (SV-04.14). Phase 3 adds these to
what SV-04.14 lets through signed out: the pages `/invite`,
`/forgot-password`, `/reset-password`, `/confirm-email`, `/unsubscribe`,
`/embed/d/<diagram id>` and `/connect-embed` with the requests they make to
show their link or use it, the sign-in at the provider (`/api/auth/oidc/`),
and `/api/embedded-diagrams/` with its own token (SH-05.5).

| Row | Action | none | view | comment | edit | admin |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Open the diagram, its docs, thumbnail and versions; star it; export it; copy it into a place of one's own; read its discussions and mark them as read; read and review its proposals (PR-07, D30); connect to it live (RT-04.1); get a token for its private embed (SH-05.4); as a guest, leave it (TM-06.4; anybody else 403) | 404 | yes | yes | yes | yes |
| A2 | Start a thread, reply, resolve and reopen, attach a thread elsewhere, change and delete one's own messages, see who can be mentioned (DS-06, D27); send a proposal, by a token only (T5), and delete one's own (D30) | 404 | 403 | yes | yes | yes |
| A3 | Save, by `PUT` or as a live batch (RT-04.2), rename, restore a version, tag one and delete one's own, upload the thumbnail and the share image, put it in a folder, delete anybody's thread or message (DS-06); lock and unlock (DM-12, D33); apply, decline and reopen a proposal and delete anybody's (PR-07, D30); ask the assistant (AI-01.5, D32) | 404 | 403 | 403 | yes | yes |
| A4 | Read and change who has access, invite guests, public or private, new link, delete another person's version, move a personal diagram to a team, delete the diagram | 404 | 403 | 403 | 403 | yes |
| A5 | Move a team's diagram out of the team | 404 | 403 | 403 | 403 | only an owner or admin of the team, else 403 |

**The rights matrix, teams.** There are three roles. The inventory's two
kinds of admin differ only in billing, which this app does not have. A
guest is not in the team and counts as "not a member" in every row.

| Row | Action | not a member | member | admin | owner |
| --- | --- | --- | --- | --- | --- |
| B1 | See the team, its members, groups and folders | 404 | yes | yes | yes |
| B2 | Create diagrams in the team; create, rename and delete folders | 404 | yes | yes | yes |
| B3 | Leave the team | 404 | yes | yes | yes, except the last owner (409 `last_owner`) |
| B4 | Have the level admin on every diagram of the team | no | no | yes | yes |
| B5 | Rename the team; invite, and revoke invitations; remove members; change a role between member and admin; manage user groups; choose the provider's values that belong to the team (TM-10.1); read and export the team's audit log (SV-12.5); see and revoke the team's API tokens (AP-01.7, D29) | 404 | 403 | yes | yes |
| B6 | Make or unmake an owner, remove an owner, delete the team | 404 | 403 | 403 | yes |

**The rights matrix, instance.**

| Row | Action | signed-in user | instance admin |
| --- | --- | --- | --- |
| C1 | Create a team | yes | yes |
| C2 | List, invite, suspend and delete accounts, give and take the admin role (SV-10), change instance settings (SV-05), email (SV-11), the provider (TM-08) and the assistant (AI-01, D32) included, read and export the instance's audit log (SV-12.5) | 403 | yes |
| C3 | Make, see and revoke one's own API tokens (AP-01, D29); set, change and delete one's own AI key (AI-13, D37) | yes | yes |

**The rights matrix, API** (Phase 4, D29): `/v1` with a token. A token has a
scope and one place, and a request may do what both the token and its person
may. The rows A to C are for sessions and answer 401 to a token.

| Row | Route | Scope | The person's right |
| --- | --- | --- | --- |
| T1 | `GET /v1/diagrams` | read | lists the diagrams of the token's place with at least the level view |
| T2 | `GET /v1/diagrams/{diagram_id}`, `.../schema`, `.../schema-full` | read | A1: view, else 404; also 404 for a diagram outside the token's place |
| T3 | `POST /v1/diagrams` | read and write, else 403 `insufficient_scope` | Personal, or B2 in the token's team |
| T4 | `GET /v1/data-types`, `GET /v1/schema-patch-contract` | read | none |
| T5 | `POST /v1/diagrams/{diagram_id}/proposals` | read and write, else 403 `insufficient_scope` | A2: comment, else 403, or 404 with none; also 404 for a diagram outside the token's place |
| T6 | `GET /v1/proposals/{proposal_id}` | read | A1 on its diagram: view, else 404; also 404 for a diagram outside the token's place |

No row lets a token apply, decline, reopen or delete a proposal (PR-07.2).

The tools of `/mcp` (D31) follow the same rows with the same tokens:
`list_diagrams` T1, `get_schema` and `get_diagram_link` T2, `create_diagram`
T3, `get_dialect_rules` T4, `propose_diagram_changes` T5, `get_proposal_status`
T6. `visualize_schema` stores nothing and needs any token, or none while the
admin has `mcp_anonymous` on.

- Every team starts with a user group **Everyone** that always holds all
  its members and gives edit on each new diagram. Reason: a new team can
  work together at once, and a team that wants less lowers one setting
- Default levels are copied to a diagram as grants when it is created or
  moved into the team. Changing a default later changes no existing diagram.
  Reason: a setting never opens old diagrams to people by surprise
- **Invitations are links.** An invitation to a team or a diagram names an
  email and gives a link the inviter can copy, so a server without email is
  fully usable (D3 of the phase-3-criteria plan); part 2's email sends the
  same link. The link holds 32 random bytes after a `#`, so no server or
  proxy log sees them; the server stores only the hash. It works once, for
  7 days, only for an account with that email, and only while the person who
  made it could still make it, so a removed admin keeps no way back in
- The app never offers an invitation because an account's email matches it:
  sign-up does not prove that an email is one's own, so only the link
  counts. For the same reason inviting answers the same whether or not the
  email has an account
- **Sign-up through an invitation** works while public sign-up is closed
  (SV-05.6), since an invited person is no stranger. The instance setting
  `invitations_create_accounts` (on by default) turns it off; then only the
  instance admin's invitations (SV-10) make accounts
- **Guests** are people with a grant on one diagram who are not in its team.
  They get view or comment, never more. Everybody invited to a personal
  diagram is a guest, so editing together takes a team; teams are free and
  unlimited. Reason: one rule for who may change a team's work
- **Leaving or being removed** ends every right the membership gave, direct
  grants included, and the invitations that person made stop working. The
  diagrams they created stay in the team
- **Moving a diagram** to another place drops its grants, guests, pending
  invitations and folder, and it then gets what a new diagram there gets.
  Its id, versions and public link stay. Taking one out of a team needs a
  team owner or admin (A5). Reason: what is made in a team is the team's
- **Deleting a team** deletes its diagrams, in one transaction, after its
  name is typed. **Deleting an account** deletes the teams where that person
  is alone; a team with other members and no other owner refuses it with 409
  `last_owner` until somebody else is an owner. This replaces the
  inventory's "deletes owned teams", which would delete other people's work
- Folders are one level deep, belong to a place and give no rights; deleting
  one leaves its diagrams in the place without a folder
- Existing diagrams stay personal after the upgrade, so nobody gains access
  by it
- **Private embeds** (SH-05, moved here from Phase 5, since they need only
  these levels) are a page of their own, `/embed/d/<diagram id>`. The
  session cookie is `SameSite=Lax` (SV-04.4), which a browser does not send
  for a page inside another site's frame, and it stays that way: a
  `SameSite=None` cookie would weaken every other page, and browsers
  increasingly block or partition such cookies anyway. Instead the frame
  opens a small window on the instance (`/connect-embed`, which no site may
  frame), where the cookie works; that window hands the frame a token that
  only reads this one diagram, for 8 hours, and ends with the session it
  came from

Sources (read 2026-12-25)
- `Set-Cookie`, `SameSite`: cross-site, `Lax` is sent only with top-level
  navigations, "navigations inside `<iframe>` elements" excluded
  (developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- Storage Access API: gives a frame its unpartitioned third-party cookies
  after a prompt, with rules that differ by browser
  (developer.mozilla.org/en-US/docs/Web/API/Storage_Access_API)
- `window.opener` is lost when the opened page sends a
  `Cross-Origin-Opener-Policy` that puts it in another group
  (developer.mozilla.org/en-US/docs/Web/API/Window/open); the server sends
  none today. That a window opened from a cross-site frame keeps its opener
  in Firefox and Safari too: (verify), SH-05.3's test proves it for the
  browsers CI runs

## D25. Email, single sign-on and the audit log

Decided 2026-12-25 (phase-3-criteria part 2), server mode only. Criteria:
SV-11 and SV-12 in `acceptance/07-platform.md`, TM-08 to TM-10 in
`acceptance/05-sharing-teams.md`, AC-05 and AC-06 in
`acceptance/02-diagrams-and-storage.md`. Email and single sign-on are off on
a new instance, and a server with neither works as before.

**Secrets of the instance**
- The SMTP password and the provider's client secret come from the
  environment or from the admin's page. One set by the environment wins and
  is read-only on the page. No answer or log line ever holds one
- Set on the page, a secret is stored encrypted (ChaCha20-Poly1305 from
  `ring`, bound to the mail server it was entered for) with the instance key: `DBTABLESKETCH_SECRET_KEY`, else
  the file `secret.key` that the server makes in the data folder, readable
  only by its user. Reason: a database backup alone then gives no secret
  away. Whoever has the data folder has both. The AI provider's key (D8,
  Phase 4) can be kept the same way

**Email**
- `lettre` sends over SMTP, with rustls as the update check already uses it
  (its `ring` backend, the one the server already has).
  There is no other way to send, so every mail service with an SMTP address
  works
- Links in mails start with `DBTABLESKETCH_PUBLIC_URL`, never with the
  request's `Host`, so email cannot be turned on without it
- Mails wait in a bounded queue in memory, not in a table. Reason: an
  invitation or reset mail holds a token of which the database keeps only
  the hash (D24), and a table of waiting mails would hold it in the open. A
  restart can lose a waiting mail; the person asks again
- **Confirmed addresses.** Sign-up proves nothing about an email (D24), so an
  account has `email_confirmed_at`, set by a link the person opens while
  signed in to that same account, by a password reset, or by a provider that
  says `email_verified`. An invitation confirms nothing, since its link can
  also be copied. Notifications, which name diagrams and people, go only to
  confirmed addresses
- **Password reset** goes to the account's address, confirmed or not. Reason:
  every account made before email was set up is unconfirmed, and the people
  who forgot their password cannot sign in to confirm. The risk, a mistyped
  address whose real owner asks for a reset, is accepted and noted here.
  `dbtablesketch reset-password` (SV-04.15) stays for servers without email
- **Notifications** start with two kinds, access given to a diagram and an
  invitation accepted. Discussions add a mention and an answer (DS-09, D27). Each person turns each
  kind off, in the settings or from the mail itself. Notices about the
  account's own security are not a choice

**Single sign-on**
- OpenID Connect through the `openidconnect` crate: the authorization code
  flow with PKCE (`S256`), `state` and `nonce`. One provider per instance,
  which also rules out mix-up attacks between providers. The redirect back
  is a top-level `GET`, so `SameSite=Lax` stays
- **An identity is the issuer plus the subject**, never the email. The
  standard forbids using the email as an identifier, and some providers let
  a person set it freely. An account gets an identity in two ways only: the
  account is made by that sign-in, or its owner connects it while signed in
  and with the password. An identity whose email belongs to an existing
  account gets nothing, and the page does not say why
- **Who may join**: by default nobody new, as with sign-up (SV-05.5); only
  connected accounts and people with an invitation. The admin can let
  sign-ins make accounts, and can require a claim with a value from everyone,
  at every sign-in. Reason: with a public provider "everyone it knows" is the
  whole world
- **When the provider takes a person away** the server is not told. So a
  session that came from the provider ends after 24 hours however much it is
  used (the admin can set 1 to 720), and the next sign-in asks the provider
  again. Suspending (SV-10.3) stays the way to end access at once
- The admin can turn password sign-in off. Instance admins always keep it, so
  a broken provider locks nobody out for good. After a change of provider,
  `dbtablesketch reset-password` gives an account without a password one
- Sign out ends the session here and then offers to sign out at the provider,
  rather than doing it unasked: that session belongs to other apps too
- **Teams from a claim** are chosen by the team, not by the instance admin.
  Reason: an admin who could map a claim to any team could map themself into
  it, and D24 gives the instance admin no access to teams. The admin only
  names the claim. The provider adds and removes only the memberships it
  made; it never makes an owner, so a team keeps its owner (TM-02.4)

**SAML is not in this milestone.** Reasons:
- `samael`, the most used Rust library for it, came out as 0.1.0 on
  2026-12-21, a new pure-Rust version with crates of its own for signatures,
  four days old when this was decided. `saml-rs` is MPL-2.0 and younger
- What goes wrong in SAML is the XML signature, and there it means signing in
  as anybody. An established OpenID Connect provider written in Go marks its
  own SAML connector as unmaintained and "likely vulnerable to
  authentication bypass vulnerabilities"
- SAML answers with a `POST` from another site, which the `Lax` cookie does
  not go along with, so it needs a second way to tie the answer to the
  browser
- In its place: an organization that has only SAML puts an identity broker in
  front that speaks SAML to its provider and OpenID Connect to this server.
  Keycloak does so and can be self-hosted (Apache-2.0)
- Looked at again after 1.0.0, when the library has a record

**The audit log**
- Records who did what for the rows A4, A5, B5, B6 and C2 of D24, and for
  accounts (sign-in, password, email, identities, API tokens for Personal; a
  token for a team is in the team's log). It never records what is in a
  diagram
- Two readers: the instance admin reads the instance's events, a team's
  owners and admins read the team's. The instance admin sees no team's
  events, as they would name its diagrams and people. Changes to a personal
  diagram are not recorded, since only its owner can make them
- Written in the transaction of the change itself, so there is no change
  without its event; no request changes or deletes one
- Kept 365 days by default (30 to 3650). People are stored by id and named
  when read, so deleting an account takes its name out of the log too

Sources (read 2026-12-25)
- OpenID Connect Core 1.0, section 5.7: issuer and subject together are the
  only stable identifier; `email` "MUST NOT be used as unique identifiers"
  (openid.net/specs/openid-connect-core-1_0.html)
- Microsoft: never use `email` for authorization, tenant administrators and
  sometimes users control it
  (learn.microsoft.com/en-us/entra/identity-platform/claims-validation); past
  200 groups a JWT has no `groups` claim but names it in `_claim_names`
  (.../access-token-claims-reference)
- RFC 9700: PKCE with `S256`, and mix-up attacks (section 4.4)
- OpenID Connect RP-Initiated Logout 1.0: `end_session_endpoint`,
  `client_id`, `post_logout_redirect_uri`. Without `id_token_hint` a provider
  may ask the person first
- OWASP Forgot Password Cheat Sheet: the same answer in the same time,
  single-use tokens stored securely, no `Host` header in links, no automatic
  sign-in, a mail after the change
- RFC 8058: one-click unsubscribe needs an HTTPS link, a `POST` without
  cookies, and a DKIM signature, which the mail service adds, not this server
- crates.io: `openidconnect` 4.1.0 (MIT), `lettre` 0.11.26 (MIT), `samael`
  0.1.0 (MIT), `saml-rs` 0.11.0 (MPL-2.0)
- The SAML connector warning: dexidp.io/docs/connectors/saml/
- Keycloak's Server Administration Guide, SAML v2.0 Identity Providers.
  Its container in CI, start time and memory: (verify) in TM-08

## D26. Real-time editing

Decided 2026-12-25 (phase-3-criteria part 3), server mode only. Criteria:
RT-01, RT-02 and RT-04 to RT-07 in `acceptance/05-sharing-teams.md`.
Messages: `09-core-interface.md`, Live editing. This replaces the Yjs
recommendation of D3 and D7.

**How changes meet: operations in the server's order.** Every change is sent
to the server as the batch of operations the core already has. The server
gives each diagram one order, runs each batch with the same core and sends it
to everybody, who run it too. The other way was a Yjs document (`yrs`) from
which the core is built.

| | Operations in one order (chosen) | A Yjs document |
| --- | --- | --- |
| Rules of the model (one primary key, no relationship to a missing column, an enum in use) | the server's core refuses the batch that breaks one, as `apply` does today | a merge knows no rules: two good changes can meet in a broken document, which every client then has to repair in the same way |
| Existing code | all operations stay as they are | every operation is written again on Yjs types, or the two are kept equal |
| Code mode | one reader on the server keeps text and schema saying the same | text and schema merge apart from each other and can disagree |
| Undo of one's own steps | has to be built (below) | `UndoManager` does it by origin |
| Offline | the waiting batches run again on return; some can be refused | merges after any time |
| Rights | the server sees each operation and refuses it | an update is a binary change of the document, to be opened before it can be judged |
| Size | nothing new in `core.wasm` | `ywasm` is 344 KB gzip with its JavaScript bindings; `core.wasm` is at 362 KB of its 400 KB budget, in static mode too |

Editing without any server for days is what Yjs is best at, and this app does
not need it: static mode has one person, and server mode has a server.

**The order**
- A batch raises the diagram's `revision` by one and is stored before anybody
  is told, so a change that shows as saved survives a crash
- The person who makes a change sees it at once. When somebody else's batch
  comes in first, their core takes its waiting batches back, runs the other
  one and runs its own again. The undo steps of today do that, since the
  waiting batches are always the newest
- What a run makes by itself travels with the batch: the ids the core made
  and `updated_at`. So every copy is equal byte for byte
- In a live batch a list position past the end means the end, since somebody
  may have deleted a row meanwhile

**Conflicts.** "At the same moment" means that the second person had not
received the first one's batch when they made theirs, whether for
milliseconds or for an hour offline.

| Two people | Outcome | Who is told |
| --- | --- | --- |
| change different objects, or different fields of one | both stay | nobody needs to be |
| change the same field at the same moment | the one that reaches the server last stays | both, with the two values |
| move or shape the same thing at the same moment | the last stays | nobody: it is on the screen, and Undo works |
| one deletes, the other changes it after | the change is refused | the one who changed it, with who deleted it |
| one changes, the other deletes it at the same moment | it is deleted with the change; undoing the delete brings back both | both |
| add rows or objects at the same place | both stay, in the server's order | nobody needs to be |
| make changes that break a rule together | the second is refused with the core's message | the second |
| give two tables one name | both stay, and Issues names them | everybody, in Issues |
| one restores a version, the other goes on | the restored document, with a version tagged just before it; later changes run on it or are refused | everybody |
| type code that no longer fits | the code stays with the person who typed it, with its errors | that person |

**Undo is one's own.** Each tab undoes only its own steps, as a new batch in
the order:
- A field goes back only while it still has the value the step gave it. What
  somebody else set since stays
- It never takes away what somebody else made: undoing "Add table" is refused
  once another person has changed that table or added to it
- A step that changes the whole diagram (Restore, an import, a dialect
  change) goes back whole or not at all
- Today's undo steps are functions that hold list positions and work only
  newest first. The recorder therefore keeps each change as data: the id, the
  field, the value before and after. One recorder serves static mode too,
  where nothing changes for the person

**Code mode**
- The server keeps the DBML text and reads it natively with the reader that
  `dbml.wasm` has. A canvas change becomes edits of the text there, and typed
  code becomes a change of the schema, each in one batch
- **The shared text always reads without errors and says what the diagram
  has.** Code with errors stays in the editor of the person typing until it
  reads, so half a table in one person's code never stops another from
  drawing (CM-04.7 holds for the person with the errors only). The price:
  others see code when it is right, not letter by letter
- That unshared code is kept in the browser as a recovery draft (PG-08.3),
  since the server does not have it
- A diagram saved with broken code before live editing keeps it: everybody
  sees its errors until somebody sends code without them

**One way to save.** Every diagram on a server is live for everybody who can
open it, also for one person alone, so there is no switch in the middle of
the work when a second one comes:
- Changes are saved as they are made. The autosave setting (DM-03.4) has no
  effect there and says so; it stays for static mode. Trying something out
  without saving is Make a copy, or a tagged version to go back to
- Save stays, and the save status says what is not at the server yet
- Without a WebSocket (some proxies block it) the editor saves as it did
  before (SV-06), with its revision check, and says that live editing is not
  available. A save by `PUT` takes its place in the same order, so nothing is
  overwritten
- The shared view and the embeds, private ones too, have no live connection
  and keep their check every 30 seconds (SH-03.6). As changes are saved as
  they are made, that check now shows them. Reason: a public page can have
  any number of readers

**Connection**
- One WebSocket per open tab, `GET /api/diagrams/{diagram_id}/live`, through
  axum's `ws` feature. The browser sends the session cookie from any site, so
  the handshake checks `Origin`, which SV-04.13 does only for writes
- Joining reads the document with `GET`, which is compressed, then asks the
  socket for what came after that revision. Reason: the socket's library has
  no compression
- The level is asked for each batch. Whoever only receives is told at once
  when a grant, a suspension or a session ends in this process, and every
  connection is checked again every 30 seconds for what happened elsewhere
- **Batches are kept for 24 hours**, and at most about 24 MiB of them for a
  diagram, which only whole documents saved without a connection reach. Whoever
  comes back within that time gets what they missed and sends what they made. After it, the editor offers
  Reload or Save as a copy (SV-06.10) instead of putting day-old changes over
  newer ones
- **An instance is one server process.** Two on one PostgreSQL database, as
  in a rolling update, stay correct, since the table takes each revision
  once, but their people see each other's changes late. Spreading over
  several servers is not in this milestone

**What goes over the wire** (measured 2026-12-25 on made-up messages and the
generated test diagrams, which compress better than real ones):

| What | Size |
| --- | --- |
| Moving a table, renaming a column | about 215 bytes |
| Adding a column | about 340 bytes |
| A cursor with a selection | about 105 bytes, at most 10 a second |
| Joining 50, 500, 2,000 tables | 84 KB, 840 KB, 3.4 MB; with gzip 3, 24, 87 KB |

By the estimate in `06-data-model.md` (about 10 times smaller) a real diagram
of 2,000 tables is about 340 KB to join.

**Presence.** Cursors, selections and who is here are sent on and never
stored. Everybody with a level is seen, viewers too: nobody watches unseen.
Names only, never emails, as a guest sees them as well (TM-06.3).

Sources (read 2026-12-25)
- crates.io: `yrs` 0.28.2 (MIT). npm: `ywasm` 0.28.2 (MIT), its module
  measured with gzip at level 9. docs.yjs.dev, Y.UndoManager:
  `trackedOrigins`
- A design tool's published account of its live editing (not named
  here, by our writing rules): the server is the authority, the last value per
  object and property stays, undo never overwrites others, no CRDT
- CodeMirror's collaborative editing example: an authority that orders text
  changes and moves late ones behind the others
  (codemirror.net/examples/collab/)
- RFC 6455: `Origin` (10.2), close codes 1001, 1009 and 4000 to 4999 (7.4)
- OWASP WebSocket Security Cheat Sheet: check `Origin` on every handshake,
  close connections when the session ends, limit sizes and rates
- docs.rs, axum 0.8.9 `WebSocketUpgrade`: 64 MB a message, 16 MB a frame by
  default. `tungstenite`'s README: no support for permessage-deflate
- nginx.org, WebSocket proxying: needs the `Upgrade` headers and closes after
  60 seconds without data by default
- To measure when building: (verify) the time and memory of a live diagram of
  2,000 tables on the server (RT-01.9, RT-06.8)

## D27. Discussions

Decided 2026-12-25 (phase-3-criteria part 4), server mode only. Criteria:
DS-01 to DS-10 and RT-03 in `acceptance/05-sharing-teams.md`. The tables are
in `06-data-model.md`, the messages in `09-core-interface.md`.

**Beside the document, never in it.** Threads are rows of the server's
database. Writing one is no change of the diagram: no revision, no new
`updated_at`, no undo step, no batch. So an export, a file, a copy, a version,
a thumbnail and the shared view hold none by their nature, not because
something filters them out.

**Where a thread hangs**
- On a table, a group, a sticky note or the whole diagram, by the object's
  id. Columns and relationships come later (Phase 5)
- "Deleted" is worked out from the document each time and not stored. So an
  undo, a redo, a restored version and a save by `PUT` all bring the thread's
  object back without any code of their own. Only the object's last name is
  stored, in the transaction that removes it, for the "Deleted table users"
  chip

**Who may do what** is rows A1 to A3 of D24, now with the smaller actions:
- view reads, and marks as read
- comment starts, replies, resolves, reopens and attaches a thread elsewhere,
  and changes or deletes its own messages. Reason: whoever may resolve a
  discussion may also say what it is about
- edit deletes anybody's message or thread, but nobody changes what somebody
  else wrote
- A thread goes with its last message. Its starter can delete the whole
  thread only while nobody else has written in it
- Deleting is final and takes the text out of the database. What an account
  wrote stays when it is deleted, as "Deleted account", since the answers
  around it would make no sense without it
- When a diagram moves to another place its threads go with it, as its
  versions do, and the dialog says so, because other people can then read
  them

**What a public visitor can learn: nothing.** The answers under the share id,
the embeds' (private ones too) and their headers are the same bytes before and
after somebody starts a thread. This holds also for a signed-in person who
could read the threads in the editor. Reason: one page that is the same for
everybody can be tested whole

**Unread** is per person: a message by somebody else, newer than what the
person has seen of that thread. The first time a person opens a diagram
everything already there counts as read, except messages that mention them.
Reason: a new member is not greeted by a year of unread threads

**Mentions** name an account by its id, so the name shown follows a rename.
The people offered are those who can open the diagram. A guest is offered
only people who have written in its discussions, since a guest never gets a
list of the team (TM-06.3). A refused id answers the same whether the account
exists or not.

**Mails** (D25, AC-06) get two kinds, both on by default: a mention, and an
answer in a thread the person takes part in (started, wrote in or was
mentioned in). The owner of a personal diagram takes part in every thread of
it, as a guest's question would otherwise reach nobody.
- **A mail holds no text of the message**, only who, which diagram and a
  link. Reason: a mail stays readable after the access ended or the message
  was deleted, and a message often says more about the schema than a name
- It waits two minutes and is not sent when the person has read the message
  by then, or when it was deleted. After an answer's mail no other goes out
  for that thread until the person has read it. A mention always mails.
  Reason: people who are live in the diagram need no mail, and a busy thread
  must not fill an inbox

**Text** is what was typed, with a small part of Markdown: bold, italic,
code, code blocks, quotes, lists and links.
- It is stored as typed and checked where it is shown: the parser gives a
  tree, and the app makes its own elements from the node types it knows.
  Everything else, HTML and images included, is shown as the characters
  typed. Nothing goes through `{@html}`, so there is no sanitizer to keep up
  to date
- An image would load from another server and tell it who reads the thread
- Links are only `http`, `https` and `mailto`
- Bare addresses are links too (decided 2026-12-28, plan
  `discussions-panel`, D3): `http`, `https`, `www.` and mail addresses, read
  by `micromark-extension-gfm-autolink-literal`. An address shows in the form
  the browser reads, so look-alike letters are seen
- A text that would keep the parser busy shows as typed: more than 12 quotes
  and lists opened in one line, or more than 1,000 marks and line breaks,
  where a link's address and an unclosed comment count for more
  (`is-slow-to-read.ts`). Measured 2026-12-28: 10,000 characters of `1. `
  took the parser 456 ms, and the slowest text found below the limit 31 ms
- The parser is `mdast-util-from-markdown`, already here for the tests. It is
  23.7 KB gzip, measured 2026-12-25, loaded with the Discussions panel only

**Live** (RT-03): messages are written over REST and told over the socket of
D26 after they are stored. They are not in the kept batches, so each diagram
counts its discussion events, and a browser that sees a gap in the count reads
again.

Sources (read 2026-12-25)
- `mdast-util-from-markdown` 2.1.0 and `micromark` 4.0.3 (both MIT, npm); the
  readme's Security section: unsafe when turned into HTML without a
  sanitizer, which is why no HTML is made from it
- svelte.dev/docs/svelte/@html: never render unsanitized content
- OWASP Cross Site Scripting Prevention Cheat Sheet: URL values need a check
  of their own, a framework's escaping does not cover `javascript:`
- `micromark-extension-gfm-autolink-literal` 2.1.0 and
  `mdast-util-gfm-autolink-literal` 2.1.2 (both MIT, npm): 3.4 KB gzip more
  than the parser alone, measured 2026-12-28

## D28. Templates on the start page

Decided 2026-12-27 by the owner: the start page shows the tools, so people
know there are some, and a few templates of common apps, one of them a full
demo, in place of the design previews. The gallery of 200 and more templates
(TP-02, TP-04, TP-06, WS-09) is dropped: a few are enough, more would waste
storage. The details below are the adviser's (plan `start-page-templates`).

- **Five templates**: Online shop (the full demo), Blog, Team project tracker
  and Booking on PostgreSQL, School on MySQL. We write them ourselves
- **A template is a `.dbts.json` file in the repository**, laid out once and
  saved. Reason: groups, colors, notes, sample data and places are in the
  file, and it opens as any file does. Its document is a chunk of its own, so
  the start page's first load does not grow with it (TP-01.6)
- **Choosing one makes a new diagram of one's own** and saves it at once: in
  the browser in static mode and on `/draw`, whatever Where to save says, and
  on a server in Personal or a chosen team. Reason: This device would ask for
  a folder first, and a template has to open with one click
- **Choosing it again is the reset**. There is no Reset command, which would
  throw changes away
- **Nothing opens by itself**, no template and no other diagram (PG-08.10)
- **The design preview's pages stay** at their addresses, since the parity
  tests compare the canvas with them (CV-19); only the links to them leave the
  start page, in every build

## D29. The REST API

Decided 2026-12-28 (phase-4-criteria part 1), server mode only. Criteria:
AP-01 to AP-06 and AP-08 to AP-11 in `acceptance/06-ai-api.md`. The rights are
the rows T1 to T4, C3 and B5 of D24, the tables are in `06-data-model.md`.
Where the inventory of 2026-11 no longer fitted what was built, it was changed.

**A second door, the same services.** `/v1` has its own routes and answers and
calls the services `/api` calls. `/api` belongs to the app and may change with
every release; `/v1` is a promise. A cookie opens only `/api` and a token only
`/v1`. Reason: without a cookie `/v1` needs no origin check (SV-04.13), and a
leaked token cannot change an account or make another token.

**Tokens**
- A token has a name, one place (Personal or one team), a scope and an expiry
  of 30 days, 90 days, 1 year or 2 years; 90 days is chosen first and "never"
  is not offered. One place each, so a leaked token for one team opens nothing
  of another. Diagrams one is a guest on belong to no place of one's own, so no
  token reaches them for now
- It holds no rights of its own: each request reads the person's level now
  (D24), so there is nothing to keep in step when a grant changes
- `dbts_pat_` and 64 hexadecimal digits. A prefix of its own lets secret
  scanners find a token in a repository, and the underscore lets a
  double-click select all of it. No checksum: prefix, length and alphabet are
  already a pattern that nothing else matches by chance
- Only the SHA-256 is stored, as for sessions; 32 random bytes need no slow
  hash
- Making one asks for the password (or TM-08.9's sign-in) and sends a security
  notice. Reason: a token outlives the session it was made in, so somebody at
  an open browser must not get a key for two years
- **Tokens end like the right they stand for.** Suspending deletes them, as it
  ends sessions; leaving a team deletes that person's tokens for it, through
  the membership's row, and joining again brings none back. A changed or reset
  password keeps them, since they never came from it; the page shows them all
- **People from a provider.** The server is not told when the provider takes a
  person away (D25), and a token would outlive that by years. So a token of an
  account that cannot sign in with a password rests while the last sign-in is
  more than 30 days ago. 30 days is the longest a provider's session may last
  there
- A team's owners and admins see and revoke the tokens that open their team,
  whoever made them, but never the secret part

**Reading**
- The list goes by when a diagram was made, not by its last change. Reason: a
  cursor over the last change skips or repeats what is saved during the walk
- No `status` and no `poll_after_seconds`: nothing is ever half ready (below)
- `/schema` is made for programs and agents: names in place of ids, no layout,
  no sample rows, which can be real data. The ids stand beside the names, since
  a proposal (AP-07) has to say which table it means
- Markdown is EX-10's, byte for byte, by `Accept` or `?format=markdown` (the
  inventory's `format=ai` says less)
- `dialect` with the document's own values, not the links' `driver` with
  `pgsql` and `sqlsrv`. Reason: one word and one spelling within the API, the
  same as in the document it answers
- Names and comments in an answer are data somebody typed. What an agent does
  with them is not the API's to decide, but nothing in them changes what the
  API does

**Creating**
- **It answers when the diagram is there**, never 202. The core reads a 1 MiB
  dump in 75 ms native (spike #306); jobs, a status to poll and their clean-up
  would cost more than the wait
- The server therefore gets the core's `import` and `file-exports` features.
  The server-storage plan had left the SQL parser out of it as nothing used
  it. What it adds to the image (budget: SV-02.9): (verify) when AP-06 is built
- `ddl`, `dbml`, `document` or `patch`, the kinds the app opens from links and
  files (D22), and no format of its own
- The server always gives the new id. With the document's own, an answer could
  tell that an id exists
- **Sent twice**: an `Idempotency-Key` header, not a guess from two equal
  bodies as in the inventory. Reason: a script may want two equal diagrams,
  and only the client knows whether it is asking again. 422 for another body
  and 409 while the first runs are the header's draft. Kept 24 hours
- A token never saves over a diagram. Changes are proposals that a person
  applies (PR-01)

**The outside**
- The envelope, the codes and the error type are `/api`'s. The inventory's
  `diagram_not_ready` has no case, and `editor_required` is `forbidden`, the
  word D24 has for it
- Unknown, expired and revoked tokens get one answer, `invalid_token`; the page
  tells the owner which it is
- **Rate limits are off** until the admin sets `api_requests_per_minute`, since
  limits are the admin's choice (D2a). Always on are the bounds that keep the
  server up: sizes, how many imports run at once, and a parser that refuses
  deep nesting. With the limit on, the headers are `X-RateLimit-*`, which
  clients know; the standard's `RateLimit` fields are still a draft
- The inventory's 200 KB for SQL and 500 KB for a patch are the import's 10 MB
  instead. Reason: what the app imports, the API imports
- **No CORS.** A token in the script of a web page can be read by everybody who
  opens it. A server of one's own in between is the way for a web app
- `api_open` lets the admin turn all of it off at once; it is on by default and
  opens nothing by itself, as every request needs a token somebody made

**OpenAPI**: the file `crates/dbtablesketch-server/openapi/v1.json`, written by
hand, not made by `utoipa`.
- `utoipa` 6 writes OpenAPI 3.2, while AP-11 promises 3.1, which more tools
  read; it would add a derive to every answer and a crate to the binary
- The website makes its reference page (WS-08) from the file, with Bun alone
- What a generator would guarantee, tests do: the paths are compared with the
  router's table and every answer of the API tests with its schema (by
  `jsonschema`, only in the tests)
- **Versions**: from 1.0.0 on nothing in `/v1` goes away or changes its
  meaning, and a CI check compares the file with the last stable release's.
  Adding a field, a code or a route is no break, and the document says so.
  Before 1.0.0 a beta may still change it, with a line in the changelog

Sources (read 2026-12-28)
- RFC 6750: `invalid_token` with 401, `insufficient_scope` with 403 and the
  scope, no error code when the request had no token at all
- Token prefixes, the underscore and checksums:
  github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/
- `draft-ietf-httpapi-ratelimit-headers-12` (2026-11-20) and
  `draft-ietf-httpapi-idempotency-key-header-09` (2026-11-21), both active
  drafts and no RFC (datatracker.ietf.org). The second asks
  for 422 with another body and 409 while the first request runs
- OpenAPI versions, 3.2.1 and 3.1.2 the newest of each: spec.openapis.org/oas/
- crates.io: `utoipa` 6.0.0 (MIT or Apache-2.0), `jsonschema` 0.68.0 (MIT);
  docs.rs/utoipa: "Rust implementation of Openapi Spec V3.2"

## D30. Proposals

Decided 2026-12-28 (phase-4-criteria part 2), server mode only, but for the
patch format. Criteria: PR-01 to PR-07 in `acceptance/05-sharing-teams.md`,
VH-07 in `acceptance/02-diagrams-and-storage.md`, AP-07 and AL-03 in
`acceptance/06-ai-api.md`. Rights: rows A1 to A3, T5 and T6 of D24. The table
is in `06-data-model.md`, the core's part in `09-core-interface.md`.

**One patch format** (AL-03): the core's own operations, as `#patch=` has them
(D22), described by one JSON Schema.
- **By id, not by name.** AP-04 gives the id beside each name. Reason: a name
  can change between reading and applying, and then the patch would hit
  another table or none; a rename by id is a rename, where a schema sent whole
  would look like a removal and an addition
- New objects have ids the writer chooses, short ones too. The server
  replaces them once, when the proposal is sent, and keeps the result: so each
  review and the applied diagram have the same ids
- `version` is 1 and may be left out, since links without it exist already
- A whole new schema in place of a patch is not taken. Reason: what it leaves
  out by mistake would count as deleted

**What it can hold**: what the review can show, and nothing else. The diff of
VH-05 does not list the diagram's name, settings and dialect or sample rows, so
a proposal cannot change them; named schemas, which it does not list either,
are added to the review. Layout changes are allowed and always counted. Reason:
a person can only answer for what they saw.

**Who may**
- view reads proposals, as it reads discussions
- comment sends them, through a token. Reason: a proposal changes nothing; it
  says what somebody thinks should change, which is what comment is for
- edit applies, declines and reopens, in a session. The routes are only under
  `/api`, which no token opens (D29), so an agent cannot apply its own
- A person may apply what their own token sent. Reason: on a personal diagram
  there is nobody else, and the review by a person is what counts, not that it
  is a second one
- The panel names the person and "through the API" or "through MCP", never the
  token's name, which only its owner and the team's admins see (AP-01.7)

**States**: `open`, then `applied`, `declined` or `expired` after 30 days.
Expiry is worked out from the time and needs no job. Each closed one can be
reopened, for 30 days from then (the inventory's "adds 30 days"). Closed ones
stay as a record until somebody deletes them. At most 100 are open on one
diagram, a bound against an agent in a loop, like the connections of D26.

**Reading one**
- The review is compare mode (VH-05), with the diagram now on one side and the
  diagram with the proposal on the other, and follows changes while it is open
- Title, message and names are plain text without links or Markdown. Reason:
  an agent may have written them from a text somebody else controls
- "Edited since" is on the changes whose old value is no longer what it was
  when the proposal was sent. The inventory had it on the whole proposal once
  the diagram had changed at all, which on a live diagram is always

**Against a newer document**
- The patch runs again on the diagram as it is now. All of it fits or it is
  not applied. Applying what fits was turned down: half a change (the column
  without its index, the table without its relationship) is something nobody
  proposed or saw
- The inventory's stale check refused every proposal once the diagram had
  changed. With live editing somebody who only moves a table would block it
  for ever. So Apply sends a `digest` of the listed changes, with their old and
  new values and whole removed objects, and the server refuses it only when
  that differs now. What was seen is what is applied

**Applying**
- One transaction: the version (VH-07), the batch and the state. It is a route
  of its own, not a batch the editor sends over the socket. Reason: the server
  takes the operations it stored, not those a browser says they are
- The batch carries the `batch_id` the editor chose, by which that tab makes it
  its own undo step. Undo is whole or not at all, as for Restore (RT-05.5)
- The version is always tagged. Restore lets a person who is alone turn that
  off; here the change was written by somebody else
- Undoing does not reopen the proposal by itself, but offers to. Reason: the
  server sees an undo as a change like any other (D26), and a state that
  followed it would need a tie between the two

**No mail and no audit event.** The agent has the address of the review in its
answer and its person is the one who waits for it; the badge tells the others.
Who applied or declined stands on the proposal itself, and edits are not in the
audit log either (SV-12.1).

The `digest` is SHA-256 by the `sha2` crate, in the core: with the lists of named
schemas it adds about 5,000 bytes gzip (measured 2026-12-29). `crypto.subtle` cannot make it, as browsers have it only in
secure contexts and an instance may run on plain `http`.

Sources (read 2026-12-28)
- `SubtleCrypto`: "available only in secure contexts"
  (developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto)
- JSON Schema draft 2020-12, `$defs`: draft-bhutton-json-schema-01, 8.2.4
  (www.ietf.org/archive/id/draft-bhutton-json-schema-01.txt)

## D31. MCP, links from a chat and the reference pages

Decided 2026-12-28 (phase-4-criteria part 3). Criteria: MC-01 to MC-07, AL-01
and AL-02 in `acceptance/06-ai-api.md`, WS-08 in
`acceptance/08-distribution-website.md`. MCP is in server mode only; links and
prompts are in both. Rights: the rows T1 to T6 of D24.

**The transport**
- The newest revision, 2026-07-28, has no sessions and no `initialize`: each
  request stands alone. That fits a server that answers and forgets, so nothing
  here needs a session, a stream or a message from the server. Every answer is
  one JSON object
- The two revisions before it are spoken too, without sessions, since clients
  move slowly. The older transport with a stream of its own (HTTP+SSE) is
  deprecated and left out
- **`rmcp`**, the official Rust SDK (3.17.1, Apache-2.0, as this project is, D38),
  as a service in the Axum router. It serves both eras and checks the headers.
  Writing it by hand was turned down: the protocol had a large change this year
  and will have more. What it adds to the image (budget: SV-02.9): 836,150
  bytes of gzip with only the server features on, from 25,022,458 to 25,858,608
  of 26,740,000 (measured in CI, 2026-12-30). By itself it answers
  only the hosts `localhost`, `127.0.0.1` and `::1`, and checks `Origin` only
  with a list; both are set to what SV-04.13 does
- **`Origin` is checked here and not on `/v1`.** The specification demands it,
  and the tool without sign-in has no token that would vouch for a request
- CI runs real clients. A test of our own would share our own misreading. Both
  official clients and the conformance suite run in the server's Playwright
  tests, so they are no required check of their own; the suite has no option for a
  token and goes through a small proxy that adds one

**Sign-in**: the tokens of D29, as `Authorization: Bearer`.
- Claude Code, Codex, Cursor and VS Code all send a header of one's own, and
  Claude's custom connectors take a fixed bearer token too
- **No OAuth before 1.0.0.** The specification makes sign-in optional and
  describes OAuth for it; the server would have to be an authorization server
  with client registration, consent and refresh tokens, a door of its own to
  guard. ChatGPT describes only OAuth or no sign-in, so it waits for Phase 5
  with AP-01's. A chat app also has to reach the server from the internet,
  which many instances are not meant to be
- What is not offered has to look so: a client that finds a web page under
  `/.well-known/` in place of a 404 fails with an error nobody understands
- The setup texts name an environment variable, never the token. Reason:
  `.mcp.json` and `.cursor/mcp.json` are files people commit
- **VS Code gets a variable too, not a password prompt** (2026-12-30). Its
  documentation now calls `.vscode/mcp.json` deprecated, to be removed in
  February 2027, and its agent refuses a server that needs a prompt. The file it
  reads is `.mcp.json`, with `${NAME}` in a header
- **Cursor is called Grok Build** in its documentation (2026-12-30), and still
  reads `.cursor/mcp.json`. The tab has the new name and says the earlier one

**The tools**: eight, few enough for an agent to choose well.
- They call the services of `/v1`, so rights, rules and codes are the same
- `get_driver_rules` is `get_dialect_rules`, and `driver` is `dialect` (D6 of
  the plan, D29)
- **Text only.** The specification wants structured data repeated as text, and
  a model would then read a schema twice
- Ids are asked for (`with_ids`), since only a patch needs them and they cost
  much of the answer
- **Never cut.** Half a schema looks whole to a model. A long one is answered
  with its table names and how to ask for some of them. 48,000 characters,
  since Claude Code puts a text above 50,000 into a file. The types and the
  patch contract are asked for one at a time; the contract is about 47,000
  characters and fits, which a test holds
- `propose_diagram_changes` takes a patch, not a whole schema (D30)
- `document` is only in the API: nobody writes one in a chat
- **Sent twice**: a tool call has no header a model could set, and an answer
  that got lost is asked again with equal arguments. So here equal arguments
  within 24 hours are one call, unlike in the API, where a script may mean two.
  The row is `api_idempotency_keys` with a key the server makes
- **Text of a diagram is marked as data** with a random value in the marks, so
  that no comment can close them. This helps a model and does not bind it: what
  protects is that no tool applies, shares or deletes anything (D30)

**The tool without sign-in**: `visualize_schema`, off by default.
- Off, a forgotten token fails at once with 401; on, the same mistake shows one
  tool and looks as if the others were gone. And parsing for strangers is work
  the admin should offer knowingly
- It is worth having beside the prompts since a model encodes a long link
  badly and the server does it right, and tells the agent what is wrong first
- The link's part after `#` reaches no server, but the call does: so nothing of
  it is stored or logged

**Limits**: one setting and one count for `/v1` and `/mcp`, or a script would
use the other door. `api_open` closes both, for the same reason.

**Links from a chat**
- The prompts are a page of the app's tools, not of the website. Reason: the
  link has to open the app one is using, and only the app knows its address
- 64,000 characters for a link that a program writes, as D22's snapshot links.
  47,000 for one that `visualize_schema` answers: with what is said around it, it has
  to fit in the 48,000 of an answer, and part of a link opens nothing (2026-12-30).
  8,000 for one a chat writes: a model makes mistakes in long encoded text, and
  chat apps cut long links at lengths they do not publish (verify)
- Two prompts: SQL is what a model writes best, and a patch has what SQL cannot
  say, groups and notes

**Files for agents**: `/agents.md` says what an agent can do here, `/llms.txt`
what there is to read. It names the API and MCP only while the site has their
pages.

**The reference pages**: `/api/` and `/mcp/`, by Bun from the server's files.
- From the **files of the shown release**, not of `develop`. Reason: the site is
  built from `develop`, where a route exists weeks before anybody can run it,
  and the site describes only what works today
- The release carries both files as assets, as the site reads the rest of a
  release from there (D1 of the download-page plan)
- No form that tries a request: it would need CORS (D29) and a token typed into
  a public web page

Sources (read 2026-12-28)
- modelcontextprotocol.io/specification/2026-07-28: Key Changes, Versioning
  and Compatibility, Streamable HTTP, Tools, Authorization
- github.com/modelcontextprotocol/rust-sdk (README, `tower.rs`) and crates.io:
  `rmcp` 3.17.0 of 2026-12-22, Rust 1.88 or newer
- npm: `@modelcontextprotocol/client` 2.6.0 (Apache-2.0),
  `@modelcontextprotocol/sdk` 1.32.3 (MIT), `@modelcontextprotocol/conformance`
  0.2.0 (MIT)
- code.claude.com/docs/en/mcp: headers, `${VAR}` in `.mcp.json`, output limits
- developers.openai.com/codex/mcp: `bearer_token_env_var`, 60 seconds for a
  tool; developers.openai.com/apps-sdk/build/auth: OAuth and `noauth`
- cursor.com/docs/mcp: `headers` with `${env:NAME}`; the program is called Grok
  Build there (read again 2026-12-30)
- code.visualstudio.com/docs/copilot/reference/mcp-configuration: `mcpServers`
  in `.mcp.json` with `${NAME}`; `inputs` deprecated (read again 2026-12-30)
- claude.com/docs/connectors/building/authentication: `static_headers`

## D32. The assistant

Decided 2026-12-28 (phase-4-criteria part 4), on top of D8. Criteria: AI-01 to
AI-11 in `acceptance/06-ai-api.md`. Server mode only, but for AI-10. Rights: the
rows A3 and C2 of D24.

**Turning it on**
- One provider for the instance (D37 adds a person's own key), set by the
  admin, from the page or the
  environment, its key kept as the mail password is (D25). Off, the interface
  has no trace of it. Reason: an entry that leads to "ask your admin" is an
  advertisement
- The address is the admin's choice alone and may be on the local network,
  since a local model is a main reason to host this oneself. So the server
  follows no redirect and takes no address from anybody else
- `http://` with a key is allowed with a warning, unlike for mail (SV-11.5).
  Reason: between two containers there is often no certificate
- **Each person is told once** which host gets what, and the server checks that
  the host is still the one they agreed to. The admin's switch applies to all
  teams: whoever may edit a diagram can export and paste it anywhere already

**Static mode has no chat.** Both providers let a browser call them (checked
with a preflight request each, 2026-12-28), but only after a switch their own
libraries call dangerous, and a key there can spend its owner's money:
- The app is on `shibbirweb.github.io`, and browser storage belongs to the
  origin, so every other project page there could read the key
- Browser extensions and any script flaw in the app could read it too, and some
  organizations' settings refuse requests from browsers
- AI-10 and the prompts (AL-01) do the same work with the chat a person already
  has. Looked at again after 1.0.0, with a domain of our own

**The provider port**: one trait, `AssistantProvider`, that takes the
instructions, messages and tools and gives a stream of text, tool calls and
the end's reason. Two adapters, on the HTTP client the server has:
- `openai_compatible` speaks **Chat Completions**, not the newer Responses API.
  Reason: it is what Ollama, llama.cpp, vLLM and most others speak. OpenAI's
  models from GPT-5.4 on take tools there only with reasoning effort `none`, so
  that is a setting, empty by default since not every server knows the field
- `anthropic` speaks the Messages API, with `cache_control` after the
  instructions and the contract, which are the same in every request
- **Tools, not structured output**, since tool calls are what both kinds and
  local servers share. Neither `strict` nor `tool_choice` is relied on: Ollama
  does not have the second. The core checks what comes instead
- vLLM needs `--enable-auto-tool-choice`, and a local server may silently drop
  the beginning of a long request. So the test request has a real one's size
  and looks for both

**An answer is a patch** of AL-03, with the operations a proposal may hold and
no others, so one contract holds for links, API, MCP and here.
- The server runs it on a copy of the document and gives new objects their ids,
  by the function the proposals use; a pasted answer (AI-10) gets the same from
  the browser's core. A model that made a mistake gets the core's message and
  up to 3 tries
- Large schemas come in several calls, each whole or not at all, put together
  as one suggestion
- It is **no proposal**: it is not stored on the server, only the person who
  asked sees it, and nobody else has to decide

**What is sent**: what `get_schema` gives, no more. No sample rows, since they
can be real data, and nobody's name, email or team. The texts of a diagram are
marked as data (D31). That does not bind a model, so what protects is that no
tool of it does anything: it can read this diagram and suggest.
- Answers have no links and no images. Reason: an address with a piece of the
  schema in it would carry it out as soon as it is loaded or clicked

**Applying**
- Only by a person, only where every change is listed, and only what they saw
  (D30's `digest`, checked by the core of the tab). Then it is a batch like any
  other of that person, with the rights checked as for any other (RT-04.2)
- One undo step, whole or not at all, as an import. No version is tagged,
  unlike for a proposal: the person asked for it and has the undo
- The model gives no coordinates. Reason: models place badly, and the app has
  a layout. "Organize" is a card that runs that layout

**The chat** is kept in the browser. The server keeps numbers only, so a backup
or an admin has nobody's questions. AI-12 may change that in Phase 5.

**Limits**: messages in a day, not tokens, since a person can count them and not
every server reports tokens. Off by default. The bounds on time, size and
number of answers at once always are on, for the server's sake.

**What the tests prove, and what they do not.** With a fake provider they prove
the request, the reading of an answer, the checks, the review and the apply.
They cannot prove that a real model gives good schemas. So before the first
release with the assistant, and each one that changes the instructions, the
tools or the contract, a person should run
`scripts/assistant/try-real-provider.ts` with their own key (no release waits
for it, since the assistant is off until an admin sets it up; D33): ten fixed requests
(two of each: generate, add, review, explain, refactor) against one provider of
each kind and one local model. It writes the answers and the documents they
make to a folder, and counts parts refused at the first try. The person reads
them and looks for wrong keys, missing relationships and invented tables. CI
never runs it.

Open, (verify) when built: how long the instructions with the contract are
(D31 expects the contract below 48,000 characters), and whether local models of
a usual size manage the patch format.

Sources (read 2026-12-28)
- platform.claude.com/docs: Streaming (events, `input_json_delta`, errors after
  a 200), Errors (400 and 402 for spending, 529; a 401 for browser requests in
  some organizations), Stop reasons, Prompt caching
- developers.openai.com/api/docs: Migrate to Responses (Chat Completions stays
  supported; tools and `reasoning_effort`; the default of `store`), Error codes
  (spend codes under 429), Chat Completions reference (`max_completion_tokens`
  in place of `max_tokens`)
- docs.ollama.com/api/openai-compatibility: supported fields, no `tool_choice`
- github.com/ggml-org/llama.cpp, `tools/server/README.md`;
  github.com/vllm-project/vllm, `docs/features/tool_calling.md`
- READMEs of `anthropic-sdk-typescript` and `openai-node`:
  `dangerouslyAllowBrowser`

## D33. Before the stable release

Decided 2026-12-28 (phase-4-criteria part 5), on top of D20. Criteria: NV-10 and
NV-12 in `acceptance/01-canvas-editor.md`, DM-12, PG-18 and PG-19 in
`acceptance/02-diagrams-and-storage.md`, EX-13 and EX-14 in
`acceptance/03-import-export.md`, WS-04 and DR-08 in
`acceptance/08-distribution-website.md`.

**The installed app** (PG-18) is static mode only.
- A server's app gets no service worker. Reason: its diagrams are on the server,
  so an app that starts without it has nothing to open, and an old copy of the
  app would meet a newer server. A lost connection is RT-04.5's matter
- Every visitor of static mode gets the worker, installed or not. Reason:
  Firefox does not install apps from a manifest, and starting offline helps
  there too
- SvelteKit's own service worker, no further library. Its documentation's
  example deletes every cache but its own; caches belong to the origin, which
  the stable app, the beta and other project pages share, so ours touches only
  names with its own path
- A new version waits until the person says Reload, and old files stay while a
  tab runs them. Reason: code is loaded on demand, so a tab whose files were
  taken away breaks at the first export
- A worker outlives a bad release, so a build that removes it exists from the
  start
- Files: `.dbts.json` only. Chrome's advice is not to take over `.json`. Whether
  each system matches an ending of two parts: (verify) when built; if one does
  not, opening from the app stays the way there

**Merging** (PG-19) is static mode and `/draw`.
- Three documents, compared by id with `diff`'s rules and by field, as live
  editing does (RT-01.3). D20 asked about every object changed on both sides;
  a name and a type of one column do not contradict each other, so only the
  same field, a delete against a change and a broken rule ask
- Without the base it cannot be told who changed what, so it is stored. Price:
  the size of the linked diagram once more in browser storage
- A place moved on both sides is mine, without a question, as D26 tells nobody
  about layout
- Only a click merges, never autosave. Reason: the file may have changed because
  somebody switched a branch in git, and the person should be there to see it
- On a server the changes meet live; Reload or Save as a copy stay for the rest
  until after 1.0.0

**The lock** (DM-12) is `settings.locked` in the document, so it goes with the
file, as D20 decided.
- It guards against slips, not against people. So edit locks and unlocks, not
  admin: whoever must not change a diagram gets a lower level, which is what
  levels are for, and in a file nothing could stop anybody
- The core refuses, not only the interface, so the server, a link's operations,
  an applied proposal and the assistant are covered by one check
- No undo step: Ctrl/Cmd+Z pressed once too often would unlock
- Sending a proposal stays possible, since it changes nothing
- View > Read-only is a state of the tab and is stored nowhere

**Files that hold the diagram** (EX-13, EX-14)
- PNG: an `iTXt` chunk, which the standard has for UTF-8 text and lets be
  compressed; D20 said text chunk. SVG: an element in `<metadata>`
- "On by default" (D20, owner) holds where the diagram is the person's own or
  public already. For a private diagram on a server it is off, since a picture
  is posted where a file would not be, and the diagram has comments and sample
  rows that nobody sees in it. The dialog says so in every case
- Thumbnails and share images never hold it: they come from the same writer
- Opening an image makes a new diagram, not linked to it. Reason: Save would
  have to draw the picture again, and would write over somebody's image
- The HTML file goes to the static app with a snapshot link (D22), not with a
  message between two windows. Reason: that needs a click, and an app that takes
  a document from any window that opens it. Above a link's 64,000 characters the
  file offers the `.dbts.json` instead
- On a server it opens the website's app, not the server: the one who gets the
  file may not reach the server, and what is behind the `#` stays in their
  browser. The dialog names the address
- Some mail programs hold back HTML attachments; the image and the `.dbts.json`
  are the other ways

**The tour** (NV-10) is a page of its own, `/tour`, on a copy that is never
stored, so it cannot touch a diagram. It is offered by a card and not by a
window over the page: a first visit shows the app and no window (PG-11.4). The
choice is kept in the browser, by account on a server.

**Docs in the palette** (NV-12) has an ID of its own, since NV-08 is accepted.
The app brings its own small file of the docs. Reason: the website's search
index is another site for a server, which would then ask it with every search,
and its form belongs to the docs library.

**The site** (WS-04) moves from Phase 5 to Phase 4b, without the older versions.
Reason: `website.yml` builds `/app/` and `/docs/` from every merge into
`develop`. That is right while there are only betas; from 1.0.0 on people would
have unreleased code under the stable address, and the installed app would load
it by itself.

**The release** (DR-08). The upgrade from every beta, the backup page's own
commands and the refusals run in CI. What only a person can do stands apart in
`08-releases.md`, Before 1.0.0, and holds nothing back: a look at a real
provider's answers needs a key that only the owner has, and the assistant is off
until an admin sets it up.

Open, (verify) when built: what the merge adds to `core.wasm` (CR-04.10's
budget), the size of the docs file (the pages are 138 KB of text today), and how
Safari treats a `file://` page that goes to the app.

Sources (read 2026-12-28)
- github.com/sveltejs/kit, `documentation/docs/30-advanced/40-service-workers.md`:
  the example worker, when browsers look for a new one, no worker while
  developing
- developer.mozilla.org: Making PWAs installable (required members, 192 and 512
  pixel icons, HTTPS or localhost, Firefox does not install from a manifest),
  the manifest's `id` and `file_handlers`, `LaunchQueue`, `<metadata>` of SVG
- developer.chrome.com/docs/capabilities/web-apis/file-handling: desktop only, a
  question before the first file, better an ending of one's own than `.json`
- www.w3.org/TR/png-3/: 11.3.3.4 `iTXt`, 12.10.1 (text for people belongs in
  `iTXt`, not in a private chunk)

**The files for Linux, macOS and Windows come last** (owner, 2026-12-29: "adding
multiple platforms slows the development", "at the end we will release for
mac/linux/windows, not now"). Until 1.0.0 the server comes with Docker alone; the
files are for people who want no Docker.
- The Rust tests run on Linux. On Windows and macOS they run only on `main`; on a
  pull request and on `develop` those jobs only report. Before, the Windows tests
  took 36 minutes of each pull request that changed Rust
- A beta has no server files. The files of the first three betas stay where they
  are
- The upgrade tests (DR-08.1) take the server of a release without files out of its
  image
- `gh workflow run release.yml` builds all five by hand, with `-f tag=v<beta>`
  for a beta
- `stable-release` runs the tests on Windows and macOS on its branch and builds
  the five files by hand before anything is promoted, so that what broke since then
  is found before `main`

## D34. Building Phase 4 and the stable release

Decided 2026-12-28 (phase-4-criteria part 6). The order itself is in
`03-feature-scope.md`, Building order of Phase 4 and Phase 4b.

**Two lanes**, as in Phase 3: the API, proposals on the server, MCP and the site
in one; the canvas, the right panel and saving in the other.
- **The review comes before both of its users.** A patch drawn on the canvas is
  what a proposal, the assistant and a pasted answer have in common, so it is a
  task of its own and reaches people first through AI-10, which needs no server
- **The assistant does not wait for the API or MCP**, though their criteria were
  written first. Reason: it needs only the patch format, the review and the text
  with ids. So neither lane stands still while the other builds the API
- The task for the pictures comes first in its lane. Reason: people meet the
  stop of 2.7 seconds today, and PR-03.7 could not be proved on a server
- The checks of upgrades and backups come early, not at the end: each beta is
  then checked as it appears

**PF-04 is a feature of its own** (#1245), not a criterion under DM-01. Reason:
DM-01 is accepted, and CI refuses an accepted feature with an open criterion;
the share image (SH-04) has the same fault. The criteria say what a person
notices and not how it is drawn, since whether a worker can do it has to be
measured.

**Changed while reading the criteria as one**
- The Definition of Done asked that every schema operation can be reached
  through the API and MCP. D29 and D30 decided otherwise: a token reads and
  proposes, and what a review cannot show is not proposed. It says that now
- No patch may lock or unlock a diagram (DM-12.7)
- A file or docs link made by a beta up to 1.0.0 leads to `/app/` and `/docs/`,
  since `/next/` exists only once there is a stable release (EX-14.3, WS-04.3)
- An `Idempotency-Key` whose diagram was deleted makes a new one (AP-06.6), as
  the same call through MCP does
- Locking a diagram whose file changed elsewhere merges first (PG-19.8)
- Prepare release writes the sample file of its version (DR-08.3), or every
  release would turn the checks on `develop` red

## D35. Tools for an agent in the browser (WebMCP)

Decided 2026-12-29, after the owner asked for WebMCP in the app. Criteria:
MC-08 in `acceptance/06-ai-api.md`. Static and server mode.

**What it is, beside MCP** (D31): with MCP an agent outside of the browser calls
the server, with a token. With WebMCP the page that is open offers functions of
its own to an agent in that browser. So it works without a server, on the
website too, and as the person who is signed in. The two share their texts and
rules, not their transport.

**Four tools**, by the page that is open: `get_schema`, `get_dialect_rules` and
`suggest_changes` in the editor, `open_schema` on the start page and the tools
pages, and in a diagram that is still empty.
- The first two answer what MC-03 answers, from the same source. Reason: an
  agent that knows one door knows the other
- No list of diagrams, and no tool for what a person does with one click. Reason:
  each tool costs the agent room, and the browser's agent can click

**A person applies.** `suggest_changes` opens the review of `change-review`
(AI-10) and ends there. Reason: D30 holds here too. The agent works in a
session that may edit, and it may have read a comment somebody else wrote as an
order to it
- It is no proposal (PR-01): nothing is stored, and it works without a server
- `open_schema` makes a new diagram that is not saved, as a link does, or fills
  the empty one that is open. Reason: there is nothing to lose, and one undo
  takes it back; an agent that makes a diagram should not need a click for it

**Any agent makes a diagram** (owner, 2026-12-29: "if user want to make diagram
by any ai agent, then an agent should able to use our app"). Each kind of agent
has a way in:

| The agent | Its way | State |
| --- | --- | --- |
| a chat without tools | a link it writes, by the prompts of AL-01 | works |
| an agent that reads web pages | `/agents.md` (AL-02), then a link | works |
| a program or coding agent, with a server | `/v1` (AP-06) and MCP (MC-04) | 0.5.0 |
| an agent in the browser | the tools of MC-08 | 0.5.0 |
| the app's own assistant, on a server | AI-01 to AI-11 | 0.5.0 |

A chat app that connects only with OAuth waits for Phase 5 (MC-05) and uses a
link until then.

**One adapter.** The standard is a draft and its names still change: the draft of
2026-12-24 has `window.toolManager`, Chrome had `document.modelContext` first, and
`navigator.modelContext` before that. One file in the app knows them
(`browser-tools.ts`), beside the one condition in the first load
(`load-agent-tools.ts`); the tools are plain functions with a name, a
text, a JSON Schema and what they answer. No package is added for it.
- The adapter knows two of them since 2027-01-01 (#1562): `window.toolManager`,
  which Chrome means to ship for everybody, without a trial, in 162 (stable
  planned for 2027-02-02), and `document.modelContext`, which the stable Chrome of
  2026-12-29 (159) has as a trial
- Where a browser has both, the tools are offered under the new names alone.
  Reason: Chrome means to keep the old ones as a trial until 166, and a tool must
  not be there twice
- The new names take the description, the input schema, the output schema and the
  annotations in `naturalLanguageProperties`. The output schema is a text for
  every tool, since a refusal is a text too
- `effectHint` is `none` for `get_schema` and `get_dialect_rules`, and `modifies`
  for `open_schema` and `suggest_changes`. Reason: the draft uses `modifies` for a
  change that is easily undone, which fits a diagram that is not saved and a
  review that the person decides on. `unknown` would let a careful agent treat
  the tool as `consequential`
- `outputTrustHint` is `untrusted` for a tool whose answer holds what people
  typed, else `trusted`, and `audienceHint` is `user` for all four
- The old names go from the adapter, the condition and the tests once Chrome's
  trial of them has ended (166)

**On at first**, with a switch in Preferences, in both builds: `/settings` is on a
server alone, and Preferences holds what this browser keeps. Reason: without an agent in the
browser nothing happens, and an agent there can read the page anyway. An admin
who turns the API off (`api_open`) wants no programs at the diagrams, so that
turns these off too. `GET /api/instance/public` says so, since `/draw` and the
tools pages have no session to ask with.

**The trial.** Chrome has WebMCP as an origin trial since version 149: a site
gets it for everybody only with a token that its owner registers, for one
address and a limited time. It was to end with 156, was extended to 162, and an
extension to 166 was asked for on 2026-12-11. Without a token it works where a person turned it on in
`chrome://flags`. The task is built and tested without a token. The website's comes in as the
build setting `PUBLIC_ORIGIN_TRIAL_TOKEN`, a `<meta>` in the built page, which the
deploy takes from the repository variable `ORIGIN_TRIAL_TOKEN` once the owner has
registered `https://shibbir.me`; whoever runs a server can send
their own as the header `Origin-Trial` from their proxy. It needs a secure
context, so a server on plain `http` has no such tools but at `localhost`.

Sources (read 2026-12-29)
- webmachinelearning.github.io/webmcp: draft report of the community group,
  2026-12-24, not on the standards track; ToolManager Interface, Mitigations
- developer.chrome.com/docs/ai/webmcp (2026-10-07), its Imperative API
  (2026-11-26) and WebMCP tool security (2026-09-01): origin trial from Chrome
  149, `document.modelContext.registerTool`, annotations, the policy `tools`
- chromestatus.com/feature/5117755740913664 and its Intent to Ship on blink-dev:
  the trial's milestones, shipping in 162. Mozilla's position is positive
  (mozilla/standards-positions 1412), WebKit's is oppose
  (WebKit/standards-positions 670)
- chromiumdash.appspot.com: stable 159.0.8154.113, the dates of 162 and 166
- Chromium's source at 159.0.8154.113 and main: `runtime_enabled_features.json5`
  (`WebMCP`, `WebMCPv2`), `core/script_tools/*.idl`, `model_context.cc`

## D36. Threads pinned on the canvas

Decided 2026-12-29. The owner's:
- The discussions stay as they are, and threads on the canvas itself come beside
  them, on a server only. They are not called comments, which tables and columns
  have
- A pin stays on its spot, or is connected to a table or a group and moves with
  it. It is connected by dropping it there and by a choice in its menu
- When that table or group is deleted the pin stays on its spot as a free one
- They have a tab of their own in the right panel, beside Discussions
- The pin of a resolved canvas thread stays on the canvas, faded
- One click in the canvas's tools shows or hides the pins
- The names: the tool **Thread**, the tab **Threads**, the button **Show threads**
- It is built before 1.0.0

The rest is the adviser's. What a discussion
is made of is a thread too (D27), in the code and the API, so docs and code say
**canvas thread** for one with a pin; people only ever read Discussion and
Thread. Criteria: DS-11 to DS-13 in
`acceptance/05-sharing-teams.md`.

**One store, two lists.** A canvas thread is a thread as D27 has it, with a pin beside
its anchor: two numbers. A free pin's thread is about the whole diagram, a
connected one's about its table or group. So rights, mentions, mails, unread
marks, resolving, live updates and the rule that the public learns nothing hold
with no code of their own; a second store would have every one of them twice.
- A thread with a pin is a canvas thread and is listed in Threads, one without is a
  discussion and is listed in Discussions. It is one or the other from its start:
  nothing turns one into the other
- Each tab has its own list, its own number of unread ones and its own Mark all
  as read
- The badge of a table, group or note counts its discussions alone, since a click
  on it opens them (DS-03.2), and a canvas thread has its pin to be seen by

**Free or connected**
- A free pin has a place on the canvas and stays there. Auto layout does not move
  it, since nothing says where it would belong then
- A connected pin has a place on its table or group, counted from the top left
  corner, and goes wherever that goes: by hand, by auto layout, with its group
- Dropping is placing a new pin as well as dragging one: on a table or a group it
  is connected, on the empty canvas it is free. The menu has Connect to and
  Disconnect, so both work from the keyboard, and Disconnect leaves the pin where
  it is
- The smaller thing wins: over a table inside a group it is the table. A sticky
  note connects nothing, since the owner named tables and groups; a pin over one
  is free. A discussion about a note is there already (DS-01)
- An object that got smaller than the pin's place (fewer columns, collapsed)
  shows it at its nearest edge; the stored place stays, so it is back when the
  object is
- A deleted table leaves the pin on its spot, free to be moved, read and
  answered. A group does the same (the owner spoke of a table only). The server
  writes down the spot when it stores the deletion; that the object is gone is
  worked out as ever (D27). So an undo connects the pin again with no code of its
  own, unless somebody has moved or connected it meanwhile
- The menu is the same at the pin, in the bubble and in the Threads tab

**The bubble** opens beside the pin, and the right panel stays as it is. It is
the panel's thread view in another frame, so both show and do the same, and
its code is loaded with the first pin that is opened or placed. On a window too
narrow for it the thread opens in the Threads tab.

**Seeing pins**
- A pin keeps its size on the screen at every zoom, unlike a badge. Reason: a
  canvas thread on an empty spot has no object by which one would find it
- Pins that would cover each other are drawn as one with their number; a click
  zooms in until they part
- The canvas's tools have a button for all pins, the faded ones too, beside the
  menu entry. It has a pin as its icon. Show comments on the canvas,
  for the comments of tables and columns (CO-12.3), stays as it is. The badges keep their own switch
  (DS-08), so nothing changes for the discussions
- A canvas thread that is asked for shows its pin while its bubble is open, also when
  pins are hidden, and choosing the Thread tool shows them all again. Reason:
  nobody should place or open something they cannot see
- A resolved canvas thread's pin is faded and has a check mark, so its color alone does
  not tell it. Among pins that would cover each other the open ones count
- The button hides all or nothing. Reason: hiding the resolved ones alone would be
  a second setting for something that is quiet already; the design preview shows
  whether it is quiet enough

**No undo step.** Placing, moving and deleting a pin is no change of the
diagram, like everything of a discussion.

For the owner's look at the preview, nothing waits: whether resolved pins can be hidden alone; whether a pin can be
connected to a sticky note too.

## D37. A person's own AI key

Decided 2026-12-30. The owner asked that everybody on a self-hosted server can
use their own paid key, kept encrypted on the server and used only for them,
with the admin's as the shared default; the Browser edition keeps no key (D32
stays as it is there), and coding agents connect through MCP (MC-05). The rest
was settled by the adviser. Criteria: AI-13 in `acceptance/06-ai-api.md`. It
changes "One provider for the instance" of D32.

**A person chooses a provider from a list, never an address.** The list has the
two public providers whose APIs the adapters speak, with addresses fixed in the
code, and the addresses an admin has added with a name. Reason: the server makes
the request, so an address of one's own would let any account make it call hosts
of the internal network. The model is free text, since models change often.

**Allowed on a new instance, and the admin can turn it off.** Reason: every
feature is there for every user, and a limit is the admin's setting, off by
default. The admin's provider need not be set up for it. Turning it off, or
taking an address off the list, uses no key from that moment on and deletes
none: its owner sees why and can delete it.

**Where it shows without a provider of the admin.** AI-01.4 hides the assistant
while nobody can use it, since an entry that leads to "ask your admin" is an
advertisement. Here a person can do something themselves, so the AI button's
menu then has "Use your own AI key", which leads to their settings, and no
panel. Where own keys are turned off and there is no provider, nothing shows, as
before.

**Which key is used**
- One's own as soon as it is saved, with a switch to use the instance's
  provider in its place. The panel always names whose key it is, the host and
  the model
- Never the other one by itself, also when a key is refused or out of credit.
  Reason: somebody would pay, or a schema would go to a host, without anybody
  having chosen it
- What a person agreed to (AI-01.6) counts for the account, the host and whose
  key it is, so a change of either asks again

**Limits.** The messages a day (AI-11.6) and the numbers of 30 days (AI-11.8)
are about what the admin pays, so they leave out one's own key. The bounds for
the server's sake (AI-11.5, AI-11.7) hold for everybody.

**The key** is kept as the instance's is (AI-01.2): encrypted with the instance
key, never answered, not even to an admin, in no log, and asked for again when
the provider changes. It goes with the account when that is deleted, and rests
while the account is suspended. The audit log says that a key was set, changed or
deleted and for which provider. An API token cannot reach it (row C3 is for a
session).

For the owner to look at, nothing waits: whether own keys should be off on a new
instance.

## D38. Apache License 2.0

Decided 2026-12-30 by the owner, in place of D1: everybody may use DBTableSketch
in their own way; who changes the code says that it is changed; who uses it gives
credit to the original repository.

- The Apache License 2.0 says this in its section 4: changed files carry a notice
  that they were changed (b), and what is made from it carries the text of our
  `NOTICE` (d), which names the project and its address. MIT asks for no word about
  changes, and the AGPL asks for the source of a changed copy that others use
- What it does not do: it asks for the credit where somebody shares the software,
  in a file, the documentation or on a screen, as they choose. It cannot demand a
  visible line in the app, nor anything of somebody who only runs a copy. A license
  that did would be one of our own, and might not be an open source one
- The name and the logo are not part of it (section 6): a fork needs its own
- A closed or paid product may be made from it. That is the price of "in their own
  way", and it cannot be taken back for a version once published
- The releases up to `0.1.0-beta.3` stay under the AGPL-3.0
- It is possible since the owner wrote all of the code. No code of an AGPL project
  was found in it on 2026-12-30 (searched for notices in the sources). The test
  samples of other projects keep their own licenses, beside them, and are in no build
- From now on no code and no dependency under the GPL or the AGPL:
  `scripts/ci/licenses.ts` refuses them for packages and crates
- `NOTICE` goes with the release files and into the image. The links to the source
  stay (SV-09), as a service

## D39. Following and presenting together

Decided 2026-12-31: the owner asked for both ("if any one lead the design other
person automatically follow the screen", and a toggle that shares the drawings of
presentation mode live); the details are the adviser's. Criteria: RT-08 and RT-09
in `acceptance/05-sharing-teams.md`. On a server alone, over the connection of D26.

**Following** (RT-08)
- A click on an avatar follows. Before, it went there once (RT-02.5): following
  begins with the same move, and any pan or zoom of one's own ends it, so nobody
  loses the old way
- The view is in every presence message already, so the follower's editor does the
  work. New in the message: whether the person presents, and whom they follow
- What the leader sees is wholly in view, also when that means a smaller zoom.
  Reason: a leader points at things near the edge too
- Presenting is followed as well, since a leader who presents would else be lost
  to their followers. That is why following is always one's own choice: nobody
  can make others follow

**Drawing together** (RT-09)
- The toggle shares one's own drawings, and is off at each start: who presents on
  a beamer should not draw on the screens of others by accident. Whoever presents
  sees what is shared, without a toggle of their own
- Drawings go over the live connection as messages of their own, beside presence.
  The server keeps what is shared in memory, for those who come later, with a
  bound for each person, and never stores it, as CV-20.7 says of all drawings
- Everybody with a level may share, viewers too, as they are seen too (D26). A
  drawing changes nothing, has a name beside it and is only on the screens of
  people who present
- Nobody changes another person's drawings, so undo stays simple and there are no
  conflicts

Open, (verify) when built: how often a stroke has to be sent so that it looks
drawn and not in steps, within 10 messages a second.

## D40. A photo for the avatar

Decided 2026-12-31: the owner asked for it on a self-hosted server, with 5 MB at
most, made small, and without keeping the original. The details are the
adviser's. Criteria: AC-07 in `acceptance/02-diagrams-and-storage.md`.

- The browser makes the picture small, and only that is sent. Reason: the original
  never leaves the person's computer, its metadata goes with it, and the server
  needs no code that opens pictures from strangers, as with the share image (D21)
- 256 by 256 pixels: the largest avatar is 80 on screen, times three for sharp
  screens. JPEG, since every browser writes it; what is see-through becomes white
- The 5 MB are the browser's rule for the file. The server's own is 64 KiB, about
  four times what such a picture needs
- The picture is in the database, so a backup has it and no folder is needed
- Its address has a random id and no account's id. Whoever is told a name is told
  the id beside it, so no rule of its own says who may see a photo, and a new photo
  has a new address, which a browser may keep for good
- An admin can remove a photo, since other people have to look at it
- Not taken from a sign-in provider: the server would have to fetch an address that
  somebody else gives it (after 1.0.0, if anybody asks)

## D41. Usage analytics

Decided 2027-01-01: the owner wants to know how people find the website and use the
app, with Google Analytics, loaded by Google Tag Manager, before 1.0.0. The details
are the adviser's. Criteria: WS-11 in `acceptance/08-distribution-website.md`.

- On the published website and its app alone, and only in a deploy that has both IDs.
  Self-Hosted has no code of it
- Nothing is loaded before the visitor agrees, since cookies for statistics need
  consent in the EU and the UK. One answer holds for the website and the app, which
  share an address; the beta keeps its own, as it does with everything (WS-04.2)
- Global Privacy Control, an embed and blocked storage count as No thanks
- Only names from fixed lists are sent, through one function that refuses any other
  value at run time too (`packages/usage-analytics`). Reason: the title of the
  editor's page is the diagram's name, and an address may hold a whole schema
- Advertising stays off: consent is given for `analytics_storage` alone, without
  Google signals or ad personalization
- The container reads the measurement ID from the page's data, so its file in the
  repository names no ID
- The container's file has defaults for the address, title and referrer, and where
  there is no other site to name the referrer is our home page, never empty. Reason:
  Google's tag takes the browser's own value where one is missing
- Each page and action says which version of the site it is, `site_version`: `stable`
  or `beta`, from the build's channel and nothing else
- In the app the question has a place of its own below the page, which gives it its
  height, so it covers neither the canvas's controls nor the status bar

## D42. Docker Hub beside GitHub's registry

Decided 2027-01-02: the owner wants the image on Docker Hub too, from now on. The
details are the adviser's. Criterion: SV-02.10 in `acceptance/07-platform.md`.

- Reason: people who look for something to host themselves search there, and Docker
  Desktop does. It shows how often the image was downloaded
- GitHub's registry stays the source and the address in the docs, since Docker Hub
  limits how much one can download without an account
- Copied and never built again, so both have the same image with the same digest
- A workflow of its own after the release: a problem with Docker Hub holds no release
  back. It compares the two registries, so the next run makes up for a failed one
- The page's text is `.github/docker-hub-overview.md`, in the order such pages have, and
  a test holds it to the image and the docs. The owner pastes it there, since the token
  of the workflow may only write images. The short description, at most 100 characters:
  `Free, open source ER diagram tool: draw database schemas, write DBML, import SQL. Self-hosted.`
- Its commands use `beta` until 1.0.0 and `latest` from then on

## D43. Open Collective, and the repository in an organization

Decided 2027-01-02 by the owner: money for the project comes through Open Collective,
as at many open source apps, with Open Source Collective as the host.

- Its rules (read that day at docs.oscollective.org): an open source license, recent
  activity or real use, a repository that belongs to an organization and not to a
  person, and two admins when possible. It keeps 10% of what comes in
- So the repository moves to the GitHub organization `dbtablesketch`, before 1.0.0,
  since people have the addresses in their setups afterwards. GitHub redirects the old
  links. Its registry does not move with it: images from then on are at
  `ghcr.io/dbtablesketch/dbtablesketch`, and the betas stay where they are. One rule,
  `imageNameOf` in `scripts/release/docker-tags.ts`, says which version is where
- What keeps the old address: the `$id` of the file format's JSON Schema and the
  namespace of a diagram inside an SVG, since files and tools out there have them
- The project board could not move with it, so the organization has a new one (#1619,
  2027-01-02), and the old one of the account `shibbirweb` is closed
- The steps are in `08-releases.md`, The move to the organization
- What sponsors get: their name, or the name and logo of a company or brand, with a link,
  on `/sponsor/` and in `README.md`, if they want to be named and for as long as they
  sponsor (owner, 2027-01-02). The links are marked as sponsored, as search engines ask
- Docker Hub stays `shibbirweb/dbtablesketch` (D42)
- Every Sponsor link, on the website and in the app, leads to the website's page
  `/sponsor/` (owner, 2027-01-02). So a link in a version that is out always works, and
  what is said about sponsors changes in one place. Sponsor and not Donate, since
  companies can be sponsors, and a donation sounds like a charity. Without an address the
  page leads to the owner on LinkedIn (owner, 2027-01-02), and says what it will pay for, and how to help without money
- The website's top menu has a Sponsor item too, between Changelog and Open the app, also in the docs
  (owner, 2027-01-02)
- The owner applies some weeks after 1.0.0, with numbers to show. The address then goes
  into the repository variable `SUPPORT_ADDRESS`, and the page has its button
- No native desktop app and no paid certificates as long as there is no sponsor: the
  server's file, Docker and the browser app that one can install stay as they are
