# 10 - Architecture, design patterns and folder structure

Status: draft (2026-11-29)

How the code is organized: the architecture style, the patterns we use and
where, and the repository folder structure. Goal (as in SendMock): a
codebase a new contributor understands quickly, with small parts that have
clear jobs and the same pattern used for the same problem everywhere.

## Research: the standard approach for Axum

Axum does not enforce a structure, but its official docs and examples and
the most-cited community guides agree (checked 2026-11-29):

1. Layered architecture with dependencies pointing inward: thin HTTP
   handlers, a domain layer with business rules and traits (ports) that
   never imports `axum` or `sqlx`, and an infrastructure layer that
   implements those traits. Also called clean or hexagonal (ports and
   adapters) architecture.
2. Share dependencies through the `State` extractor. Axum's docs: "You
   should prefer using `State` if possible since it's more type safe" (over
   request extensions). `FromRef` gives handlers a sub-state.
3. Hold ports in the state as trait objects (`Arc<dyn Trait>`). Axum's
   official dependency-injection example: "Using trait objects is
   recommended unless you really need generics." Async trait methods used
   through `dyn` need the `async_trait` crate (native `async fn` in traits
   is not object safe). Generics are the accepted alternative where static
   dispatch matters.
4. One error type at the HTTP edge: an `AppError` that implements
   `IntoResponse`, with `From` conversions so `?` works in handlers;
   `thiserror` error types per layer.
5. Routes live next to their handlers and small routers are merged; larger
   apps group modules by feature, each with its handlers, service and
   repository.
6. Do not overbuild: add a crate or abstraction when there is a real need.

Sources
- Axum docs, Sharing state with handlers:
  https://github.com/tokio-rs/axum/blob/main/axum/src/lib.rs
- Axum examples (dependency-injection, error-handling,
  routes-and-handlers-close-together, testing):
  https://github.com/tokio-rs/axum/tree/main/examples
- Bulletproof Rust Web, Architecture:
  https://gruberb.github.io/bulletproof-rust-web/architecture.html
- Clean Architecture in Rust:
  https://dev.to/mrakdon/clean-architecture-in-rust-structure-and-implementation-m2m
- Hexagonal architecture in Rust:
  https://tuttlem.github.io/2025/08/31/hexagonal-architecture-in-rust.html
- Feature-based backend structure:
  https://users.rust-lang.org/t/structuring-a-rust-backend-feature-based-architecture-that-scales/137452
- Structuring and testing Axum applications:
  https://shuttle.rs/launchpad/issues/2023-17-11-issue-12-testing-axum-applications

## Overall shape: ports and adapters

```
             +-----------------------------------------------+
  Svelte UI  |  dbtablesketch-core (pure Rust, no I/O)       |  Axum server
  (worker) ->|  model, commands, undo, validation,           |<- REST, MCP, WebSocket
             |  dialects, import, export, layout, DBML       |
             +-----------------------------------------------+
     ports:   CoreClient, StorageAdapter          ports: repositories, mailer, AI provider
  adapters:   browser, file, server storage    adapters: SQLite, PostgreSQL, SMTP, AI APIs
```

- The core is the domain: pure logic, no I/O ("functional core, imperative
  shell"). The same core runs in the browser as WASM and natively in the
  server
- Everything that touches the outside world sits behind a trait (Rust) or
  an interface (TypeScript), so it can be swapped or faked in tests

## SOLID, applied to this stack

- Single responsibility: parsing, validating, storing, rendering and
  exporting are separate units, never one big function
- Open/closed: a new dialect, import format, export format or validation
  rule is a new type registered in its registry; existing ones are not
  edited
- Liskov substitution: every implementation of a trait or interface honours
  the same contract (inputs, errors, side effects)
- Interface segregation: small, focused traits (`DiagramRepository`,
  `Mailer`, `AiProvider`, `Clock`, `IdGenerator`) instead of one large
  service
- Dependency inversion: logic depends on traits; implementations are passed
  in through constructors or `AppState`, never created inside the logic or
  reached through globals

## Rust core patterns (`dbtablesketch-core`)

| Pattern | Where |
| --- | --- |
| Command | every `apply` operation (`table.add`, `column.update`, ...) is a typed command that produces its inverse; undo and redo replay inverses |
| Strategy | `Dialect` trait, one implementation per database (MySQL, MariaDB, PostgreSQL, SQL Server, SQLite): type catalog, quoting, SQL output |
| Adapter | one importer and one exporter per format behind `Importer` and `Exporter` traits |
| Registry / factory | dialects, formats and validation rules are looked up by key |
| Observer | the core emits events (`changed`, `history`, `issues`, `dirty`, `progress`) and the UI subscribes |
| Value object | `Id`, `Identifier` (a valid table or column name), `ColumnType`, `Dialect`: validated on creation, never raw strings in core code |
| Builder | documents and test fixtures |

## Server patterns (`dbtablesketch-server`)

Layers, each calling only the layer below:

```
API layer        per feature: routes.rs, handlers.rs, dto.rs   (thin: parse, call, respond)
service layer    per feature: service.rs                       (rules, uses the core crate)
ports            per feature: repository.rs traits             (what the service needs)
infrastructure   infrastructure/: sqlx repositories, SMTP, AI   (implements the ports)
```

- `AppState` holds ports as `Arc<dyn Trait + Send + Sync>` and is read with
  `State` (sub-states through `FromRef`); traits use `async_trait`
- Errors: `thiserror` types per layer, mapped once to HTTP responses by
  `AppError: IntoResponse` (and to MCP errors at the MCP edge)
- Handlers never contain business rules or SQL; services never know HTTP
  status codes or SQL
- A shared operations layer (one command object per use case, as in
  SendMock) is added only when REST and MCP serve the same use cases
  (Phase 4), not before
- Tests: services against in-memory fakes of the ports; API tests run the
  real router with a test `AppState`

## Frontend patterns (`apps/web`, `website`)

- Feature folders: each feature owns its components, state and calls to the
  core; shared building blocks live in `packages/ui`
- State and display apart: state lives in Svelte 5 rune-based classes,
  provided through Svelte context (no global singletons); components receive
  data through props and render it
- Adapters: `CoreClient` talks to the core (TypeScript core first, WASM
  later); `StorageAdapter` has browser, file and server implementations
  chosen per deployment mode
- Compound components for complex widgets (table editor, relationship
  popup, export dialog)
- Design tokens only: colors, spacing, radius, typography and motion come
  from the shared theme; no hard-coded colors or one-off copies of a
  component

## Keep it simple

- Prefer composition over inheritance
- Add an abstraction only when there is a second real use, or a test needs
  it
- When a pattern is used, use it the same way everywhere

## Folder structure

### Top level

```
dbtablesketch/
├── crates/                      Rust (Cargo workspace)
│   ├── dbtablesketch-core/      pure logic, no I/O (shared by browser and server)
│   ├── dbtablesketch-wasm/      WASM wrapper around the core (builds core.wasm, import.wasm, dbml.wasm and export.wasm)
│   └── dbtablesketch-server/    Axum server (server mode)
├── apps/
│   └── web/                     Svelte 5 app (static mode and server mode UI)
├── website/                     Next.js landing page and docs with Fumadocs (GitHub Pages)
├── packages/
│   ├── ui/                      shadcn-svelte components and theme tokens (shared)
│   ├── core-protocol/           UI to core message types and conformance tests
│   └── file-format/             .dbts.json reading, upgrades and writing; JSON Schema and fixtures
├── docs/
│   ├── plans/                   planning docs, PROGRESS.md, acceptance/
│   └── wiki/                    user docs (source of the website docs)
├── scripts/                     roadmap/, version.ts, acceptance.ts, ci/, assistant/ (a trial with a real provider, never run by CI)
├── .github/                     workflows, templates, dependabot, CONTRIBUTING, CODE_OF_CONDUCT,
│                                SECURITY, SUPPORT, CODEOWNERS
├── Cargo.toml                   Rust workspace
├── package.json                 Bun workspaces (apps/web, website, packages/*)
├── rust-toolchain.toml
├── Dockerfile
├── README.md, LICENSE (Apache-2.0), NOTICE, CHANGELOG.md
├── AGENTS.md                    rules for contributors and coding agents (CLAUDE.md points here)
└── .editorconfig, .gitignore, .gitattributes
```

### Rust core: `crates/dbtablesketch-core/src/`

```
lib.rs
model/          document, table, column, index, relationship, group, note, ids, layout
commands/       one type per operation with its inverse
history.rs      undo and redo stack
session.rs      document + history + revision; handles protocol requests
protocol/       request, response and event types (match packages/core-protocol)
dialects/       Dialect trait + mysql, mariadb, postgresql, sqlserver, sqlite, type catalogs
validation/     Rule trait + rule registry (errors and warnings)
import/         Importer trait + registry: sql, dbml, rails, json   (cargo feature "import")
export/         Exporter trait + registry: sql, laravel, blueprint, adonis, json, dbml, markdown
layout/         auto layout
search.rs       fuzzy search over tables and columns
dbml/           lossless DBML syntax tree and code-to-canvas sync (Phase 2)
format/         file format versions and upgrade steps (same schema and fixtures as
                packages/file-format, see File format below)
```

### Rust WASM wrapper: `crates/dbtablesketch-wasm/`

```
src/lib.rs      wasm-bindgen entry: receives protocol messages, posts events
```

Built four times with cargo features: without any for `core.wasm`, with
`import` (the import parsers) for `import.wasm`, with `dbml-import` (the
DBML parser) for `dbml.wasm`, and with `export` (every export but our own
file and DBML) for `export.wasm`.

### Rust server: `crates/dbtablesketch-server/`

```
src/
├── main.rs                 command line (clap): starts the server, `healthcheck` for Docker
├── lib.rs                  build_router(state), used by main and tests
├── config.rs               settings: flags, environment, TOML file, defaults
├── state.rs                AppState with Arc<dyn ...> ports, FromRef sub-states
├── error.rs                AppError: IntoResponse
├── routes.rs               merges feature routers, serves the embedded app
├── assets.rs               rust-embed of the apps/web build
├── features/               one folder per feature, each the same shape:
│   ├── diagrams/
│   │   ├── mod.rs
│   │   ├── routes.rs
│   │   ├── handlers.rs
│   │   ├── service.rs
│   │   ├── repository.rs   trait DiagramRepository (the port)
│   │   └── dto.rs
│   ├── diagram_making/     a document made from SQL, DBML or a patch, and the review of a patch for proposals and the assistant, on threads of its own, Phase 4 (D29, D30)
│   ├── versions/
│   ├── auth/               sessions, sign-in, rate limit, first-run setup
│   ├── accounts/
│   ├── settings/           instance settings, update check
│   ├── teams/              Phase 3
│   ├── single_sign_on/     OpenID Connect: settings, sign-in, connected accounts, teams from a claim, Phase 3 (D25)
│   ├── realtime/           WebSocket, one ordered document per open diagram, presence, Phase 3 (D26)
│   ├── discussions/        threads, messages, read marks, Phase 3 (D27)
│   ├── proposals/          sending, reviewing and applying proposed changes, Phase 4 (D30)
│   ├── api_tokens/         making, checking and revoking tokens, Phase 4 (D29)
│   ├── api/                `/v1`: its routes, answers and entity tags over the services above, Phase 4 (D29)
│   │   ├── route_rules.rs  every route with its row T1 to T6; V1Router builds none without one
│   │   ├── token_bearer.rs the check in front of each route, and the person a handler gets
│   │   ├── json_body.rs    a JSON body with its refusals, and its hash
│   │   ├── creating.rs     `POST /v1/diagrams`
│   │   ├── idempotency.rs  `Idempotency-Key`: the header, the service and its port
│   │   ├── routes.rs
│   │   ├── handlers.rs
│   │   └── dto.rs          the `data` envelope and the promised answers
│   ├── mcp/                `/mcp`: the tools over the same services, with `rmcp`, Phase 4 (D31)
│   │   ├── routes.rs       the one path, and how `rmcp` is set up: no session, no stream
│   │   ├── revisions.rs    the revisions that are spoken, and the refusal of every other one
│   │   ├── server_handler.rs  what the server says of itself, and what answers a request
│   │   ├── tool_list.rs    trait McpTool, the tools of tools.json by scope, and the call of one
│   │   ├── arguments.rs    reading a tool's arguments; tool_answer.rs, what it answers or refuses
│   │   ├── marked_text.rs  marks around what a person typed
│   │   ├── equal_calls.rs  the same call twice is one, over the keys of `Idempotency-Key`
│   │   ├── schema_link.rs  the link `visualize_schema` gives
│   │   └── tools/          one file for each tool, and what several share
│   └── assistant/          one question with its requests, checks and limits, Phase 4 (D32)
│       ├── settings.rs     the provider of the page or the environment, and `AskedProvider`, the one a question goes to
│       ├── provider.rs     trait AssistantProvider (the port), its events and failures
│       ├── test_request.rs Send a test request, with its six steps
│       ├── instructions.md what every model is told; instructions.rs adds the contract of a patch
│       ├── schema_for_a_model.rs  the diagram between marks, as the core writes it
│       ├── question.rs     the chat and the diagram as one request
│       ├── tools.rs        the model's four tools; findings.rs and suggestion.rs hold what it calls them with
│       ├── answering.rs    the loop of one question, and answer_events.rs, what the browser hears of it
│       ├── open_answers.rs one answer at a time for a person, 20 on the server
│       ├── usage.rs        messages and tokens of a day; daily_clean_up.rs
│       └── routes.rs, handlers.rs, service.rs, repository.rs, dto.rs
└── infrastructure/         adapters that implement the ports
    ├── db/                 sqlx pool, migrations, SQLite and PostgreSQL repositories
    ├── mailer/             SMTP
    ├── openid_provider.rs  the organization's provider: discovery document, keys, tokens
    └── assistant_providers/ the two adapters of AssistantProvider: OpenAI-compatible and Anthropic, Phase 4 (D32)
openapi/v1.json             the REST API's description, written by hand and checked against the tests' answers and the last stable release (AP-11, D29)
mcp/tools.json              the MCP tools' names, inputs and texts, written by hand (MC-07, D31)
migrations/
├── sqlite/
└── postgres/
tests/                      API tests: real router, test state
```

#### A diagram for a model

The assistant (D32) and the MCP tools (D31) give a model the same text of a
diagram, and the core writes all of it:

- `write_export(&MarkdownAiExporter, &diagram, Some(&scope), &options, 0)`,
  with the options `with_ids: true`, `revision`, `mark` and `tables`. `mark` is
  16 to 64 letters and digits, new and random for each request
  (`RequestMark::random`): the text then stands between two marks, after the
  sentence that says it is data. `tables` is the list of names for reading only
  some tables, or null
- The answer has at most `LONGEST_AGENT_TEXT` (48,000) characters. A schema
  that would be longer comes as the names of its tables, which
  `is_table_names_answer` tells. A name that fits no table, or tables of two
  schemas, is `invalid_request`, with a message a model can use
- `text_between_marks` puts the same marks around any other text that people
  typed, such as the reason why a patch does not fit, which can hold names
- `AskedDiagram` and `RequestMark` (`features/assistant/schema_for_a_model.rs`)
  wrap this for one question. When `mcp` needs them they move to a place both
  features use; neither feature imports the other
- Reading and writing a large diagram takes many milliseconds, so both run in
  `spawn_blocking`

### Svelte app: `apps/web/src/`

```
routes/
├── +layout.svelte
├── +page.svelte            diagram list
└── d/[id]/+page.svelte     editor
lib/
├── core/                   CoreClient, worker bootstrap, WASM loader
│   └── ts-core/            temporary TypeScript core (replaced by WASM)
├── storage/                StorageAdapter + browser, file and server implementations
├── state/                  rune-based state classes, provided through context
├── features/
│   ├── canvas/             Svelte Flow canvas, nodes (table, group, note), relationship edges
│   ├── inspector/          left panel: table editor, column rows, indexes
│   ├── code-mode/          CodeMirror DBML editor (Phase 2)
│   ├── import-export/
│   ├── diagrams/           list, settings dialog
│   ├── history/            undo and redo, versions
│   ├── command-palette/
│   ├── shortcuts/
│   └── memory-panel/
└── components/             app-wide components built on packages/ui
tests/
├── unit/                   Vitest
├── e2e/                    Playwright
└── server/                 Playwright against the real server binary
    └── real-provider/      the realm and the steps of Keycloak, which CI runs in a container
```

The app is a SvelteKit app in single-page mode (`adapter-static`, no
server rendering), so it deploys as static files to GitHub Pages and is
embedded in the server binary unchanged.

### Website: `website/`

```
src/routes/
├── (home)/                 landing page
├── docs/[...slug]/         docs pages (synced from docs/wiki)
├── changelog/
└── download/
src/lib/components/
scripts/sync-docs.ts
tests/                      Playwright, axe, Lighthouse
```

### Shared packages

```
packages/ui/                shadcn-svelte components, theme tokens (CSS variables), Tailwind preset
packages/core-protocol/     message types, CoreClient contract, conformance test suite
packages/file-format/       .dbts.json files: read, upgrade, validate, write (TypeScript)
├── schema/                 dbtablesketch.schema.json, the published JSON Schema
├── fixtures/               documents every implementation is tested against
└── src/                    reader, writer, upgrade steps registry, file names
```

## File format (decided 2026-11-30, CR-06)

The file format (`06-data-model.md`, File format) is specified by
language-neutral files, so the TypeScript reader now and the Rust reader
later are proven against the same thing, the way the conformance suite
proves the two cores:

- `packages/file-format/schema/dbtablesketch.schema.json`: the JSON Schema
  of the current `format_version`. Its `properties` order is the stable key
  order of saved files, so the writer and the schema cannot drift apart
- `packages/file-format/fixtures/`: `valid/` documents (each must validate
  and be written back byte for byte), `upgrade/` (a synthetic version 0
  document and its expected result), `newer/` (opens read-only) and
  `invalid/` (each must be refused). The folder's README lists them

Phase 1 runs on the temporary TypeScript core (D14), so files are read and
written in TypeScript first: `packages/file-format` (pure functions, no
I/O) is used by the temporary core for `open` and `serialize`, and by the
app where it needs a file name or a quick check before sending bytes to
the core. It validates with Ajv against the schema; Ajv compiles
validators with `new Function`, so a future Content Security Policy for
the app needs Ajv's standalone code instead (verify then).

Upgrade steps follow the registry rule: each is its own module with
`fromVersion` and a pure `upgrade(document)`, listed in one array; the
reader picks steps by version, never through a growing `match`. The Rust
core's `format/` module follows with the Rust core (Phase 1b): serde types
in the same key order, the same upgrade steps, and Rust tests that read
the same fixtures and compare its output with theirs byte for byte.

## Mapping

| Concept | Folder |
| --- | --- |
| Domain | `crates/dbtablesketch-core` |
| API layer | each server feature's `routes.rs`, `handlers.rs`, `dto.rs` |
| Ports | server `repository.rs` traits; `packages/core-protocol` and `StorageAdapter` in the browser |
| Adapters | server `infrastructure/`; `apps/web/src/lib/storage` and `lib/core` |
| UI features | `apps/web/src/lib/features/*` |
