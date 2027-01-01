# 09 - Core interface (UI to core messages)

Status: draft (2026-11-29)

How the Svelte UI talks to the core that owns the diagram. The UI is built
first on a temporary TypeScript core (D14), then the Rust core compiled to
WASM replaces it behind this exact interface. Both run in a Web Worker, so
the UI never notices the swap.

## Rules

1. The core owns the diagram document (`06-data-model.md`). The UI never
   holds or changes the document itself; it sends requests and applies the
   changes the core announces.
2. Every call is async and message-based (request in, response out, events
   pushed), exactly as it works across a Web Worker boundary.
3. The UI keeps only what it needs to draw: a light position index of every
   object, and full render data for what is on screen.
4. One protocol, two implementations (TypeScript now, Rust later), proven
   identical by one shared conformance test suite.
5. Everything that changes the schema or layout goes through `apply`, so
   undo, redo, autosave, validation and live editing all see every
   change.

## Pieces

```
Main thread                                   Web Worker
+-------------------------------+             +------------------------------+
| Svelte UI, Svelte Flow canvas |   messages  | Core (TS now, Rust WASM later)|
| CoreClient (typed, promises)  | <---------> | document, undo history,       |
| StorageAdapter                |             | validation, import, export,  |
| (browser, file, server)       |             | layout, search, DBML         |
+-------------------------------+             +------------------------------+
```

- `CoreClient` (TypeScript, main thread): one typed function per request,
  returns promises, exposes events as Svelte stores
- Core (worker): handles requests, keeps the document and history, emits
  events
- `StorageAdapter` (main thread): saves and loads document bytes; the core
  never touches storage directly (see Persistence)

Types live in a workspace package, `packages/core-protocol`. During the UI
phase the TypeScript types there were the source of truth; since the Rust
core's last CR-03 task (2026-12-13) the Rust types are: they generate every
protocol type with `ts-rs` (decided 2026-11-29), written as committed `.ts`
files into `packages/core-protocol`, and CI checks the two match. What stays
written in TypeScript is what no Rust type describes: the request map
(`RequestMap`, naming each request's generated payload and result) and the
event map (`EventMap`), the envelope's message types (generic over the
request and event names), the names derived from them, the runtime lists
checked against them (`requestTypes`, `eventTypes`, `errorCodes`) and the
palette. A change to a protocol type starts in the Rust core and is
regenerated. `ts-rs` sits behind the core's optional
`typescript` feature, so neither WebAssembly module carries it. The files go
to `packages/core-protocol/src/generated/` (one per type) and the
package's own files re-export them under their usual names;
`bun scripts/ci/generated-protocol-types.ts --write` regenerates them, and
the CI step "Protocol types match their Rust source (CR-03.13)" runs the
same script without `--write`, failing when a fresh generation differs.

The published patch format (AL-03, D30),
`packages/core-protocol/schema-patch-contract.json`, comes from the same Rust
types with `schemars`, behind the core's optional `patch-contract` feature,
which neither the server nor a WebAssembly module turns on.
`bun scripts/ci/schema-patch-contract.ts --write` makes it again, and CI runs
the script without `--write`. A field that takes `null` says so with
`schemars(extend("nullable" = "optional"))` (`"required"` when it may not be
left out), since `schemars` cannot tell it from one that may only be left out;
`schema-patch-contract.test.ts` compares both with the generated types.
The website serves the same bytes at `/schema-patch-contract.json`. The shared
patches in `packages/core-protocol/fixtures/schema-patch/` hold the contract
and the core to each other (AL-03.3): both take each valid one and refuse each
invalid one, and `scripts/ci/stable-patch-fixtures.ts` runs the valid ones of
the last stable release too (AL-03.5).

## Message envelope

```ts
// UI -> core
{ v: 1, id: 42, type: "apply", payload: { ... } }

// core -> UI, response to id 42
{ v: 1, id: 42, ok: true, revision: 108, result: { ... } }
{ v: 1, id: 42, ok: false, error: { code: "not_found", message: "Table t-9 does not exist", details: { id: "t-9" } } }

// core -> UI, pushed event (no id)
{ v: 1, event: "changed", revision: 108, payload: { ... } }
```

- `v`: protocol version
- `id`: request number chosen by the client, echoed in the response
- `revision`: the document revision after the request; increases by one per
  applied change, so the UI can ignore anything older than what it has
- Large data (file bytes, export output) travels as transferable
  `ArrayBuffer`s, not copied strings

Error codes: `invalid_request`, `invalid_op`, `not_found`, `conflict`,
`merge_refused`, `parse_error`, `unsupported`, `too_large`, `cancelled`, `no_document`,
`locked`, `internal`.

## Session requests

| Request | Payload | Result |
| --- | --- | --- |
| `hello` | `{ client_version }` | `{ core: "ts", "rust" or "stub" (the conformance harness's own test core), core_version, protocol_version, capabilities }` |
| `new` | `{ name, dialect, settings? }` | `{ document_id }` |
| `open` | `{ bytes, format?, name? }` (our JSON, SQL, DBML, Rails; detected when omitted; `name` names a diagram made from another format, added 2026-11-30) | `{ document_id, warnings, read_only }` (`read_only` for a file from a newer `format_version`, CR-06.3) |
| `close` | | |
| `serialize` | `{ format: "dbtablesketch", mark_saved? }` | `{ bytes }` (pretty JSON, stable key order); `mark_saved` defaults to true, false is for recovery drafts (added 2026-11-30). Waits a short time for the DBML text to follow the diagram (Code mode) |
| `stats` | | `{ wasm_memory_bytes, core_heap_bytes?, tables, columns, relationships, revision }` (for the memory panel, D12; core_heap_bytes only from the TypeScript core) |
| `diagram.summary` | | `{ document_id, name, dialect, relationship_style, read_only, locked, tables, columns, relationships, groups, notes }` (for the diagram list and the title bar; added 2026-11-30; `relationship_style`, the line notation the canvas draws, added 2026-12-01, RL-10) |
| `cancel` | `{ job_id }` | |

A document opened with `read_only: true` can be viewed, searched and
exported, but `apply`, `undo`, `redo`, `import.apply` and `serialize` fail
with `unsupported`, so the app never overwrites fields it does not know
(`06-data-model.md`, File format).

`capabilities` lists what the core supports, so the TypeScript core can
start small and the UI hides what it cannot do yet (settled 2026-11-30):
every supported request by its name (`apply`, `viewport.set`), `op:<name>`
for every supported operation (`op:table.add`), and `open:<format>`,
`serialize:<format>`, `import:<format>` and `export:<format>` per format
(`import:dbml`); code mode is there when `dbml.edit` is. A
known request or operation the core does not support fails with
`unsupported`; an unknown one with `invalid_request` (request) or
`invalid_op` (operation).

Session details (settled 2026-11-30, while building the TypeScript core):
- `new` and `open` start at revision 0 with empty history and `dirty`
  false, and announce `history` and `dirty`
- `serialize` marks the current revision as saved, so `dirty` clears (there
  is no separate "mark saved" request); saving the same document twice gives
  the same bytes. With `mark_saved: false` it only returns the bytes and
  leaves `dirty` and the saved revision alone: the app writes recovery drafts
  that way shortly after every change (PG-08.3), so the leave-page prompt
  and the save state stay right. A read-only document refuses both forms
- Requests that need a document (everything except `hello`, `new`, `open`,
  `close`, `cancel`, `view.set` and `catalog.get`) fail with `no_document`
  when none is open
- `open` refuses bytes that are not JSON or a diagram file that breaks the
  file format with `parse_error`, and a format it cannot open (not ours, or
  a newer version it cannot read) with `unsupported`; `details.problems`
  lists where (`/schema/tables/0/name: must be string`)
- `meta.updated_at` and `meta.app_version` are stamped on every change
  (including undo and redo), never on `serialize`
- Bytes sent to the worker are transferred, so the caller's `ArrayBuffer`
  is empty afterwards

## Editing: `apply`

All changes go through one request with a batch of operations. A batch is
atomic (all or nothing) and is one undo step.

```json
{
  "type": "apply",
  "payload": {
    "label": "Add column",
    "merge_key": null,
    "ops": [
      { "op": "column.add", "table_id": "t-users", "index": 2,
        "column": { "id": "c-new", "name": "email",
                    "type": { "name": "varchar", "params": [255], "array_dims": 0 },
                    "nullable": false } }
    ]
  }
}
```

- The client creates ids (UUIDv7) for new objects, so it can focus the new
  name input at once; the core rejects duplicates
- Omitted fields take defaults from the data model and diagram settings
- `merge_key`: consecutive batches with the same key merge into one undo
  step (nudging with arrow keys, dragging a color or size slider). Name
  fields do not need it: they commit once, on Enter or blur
- Result: `{ revision, issues_changed }`; the actual changes arrive as a
  `changed` event, the same way every other change does. A batch with a
  `dialect.change` also returns `dialect_change`, its report (see the
  operation rules below)
- The core sends `changed`, `history` and `dirty` before the response, so
  the UI holds the change when the request's promise resolves
- On a document with `settings.locked` every batch fails with `locked` ("This
  diagram is locked.") but the one that is only `diagram.lock { locked }`; so do
  `undo`, `redo`, `import.apply`, `patch.apply`, `layout.auto`, `dbml.edit` and
  `dbml.format` (DM-12, D33, built 2027-01-01). Whatever only reads goes on:
  `serialize`, exports, `patch.review`, `search` and `dbml.get`. A text that does
  not say what its locked diagram has is written again once that is unlocked
- `diagram.lock` is no undo step: the history stays as it was and works again
  after unlocking. Setting what is set already announces nothing. A batch is judged
  by the document before its first operation, so on an unlocked one the lock may
  follow other operations, which are a step without it. It waits until code that
  was typed before it was read, as `serialize` does. `settings.update` refuses the
  field, and neither `document.replace` nor `changes.revert` locks anything
- An empty `ops` list fails with `invalid_request`. A failing operation
  rolls the whole batch back and its error carries `details.op_index`
  (settled 2026-11-30)
- Defaults for new objects (settled 2026-11-30): columns are not null,
  not keys, no default, no comment; tables have no schema, group or
  comment; relationships have no name, both ends required, no actions; a
  new table without `position` is placed at 0, 0 with the default width.
  A new table without `color` takes the diagram's `default_table_color`
  (DM-05): with `auto`, the palette color after the last table's in the 12
  table colors (tables without one, or with a color outside the palette,
  are passed over; blue with none), so new tables are never grey; with a
  hex color, that color (TB-04.3, added 2026-12-02; `nextTableColor` and
  `tableColorPalette` in the protocol package).
  A new column without `type` (in `column.add` or `table.add`) takes the
  diagram's `default_column_type` setting (CO-18.2, added 2026-11-30)

### A link's operations: `patch.apply`

`patch.apply { ops, label, snap_step? }` applies the operations of a `#patch=`
link (PG-04.3, settled 2026-12-24) to an open diagram without objects, as one
undo step, and answers as `apply` does. Unlike `apply` it takes the ids as the
link's writer chose them, which may look like names (`"id": "users"`):

- Every object the operations make gets a new id from the core, and every
  field that names an id is changed with it: `id`, `ids`, `*_id`, `*_ids`, the
  `columns` of `records` and both sides of an `id_map`. A name, a comment or a
  value with the same text stays
- An operation that names an id no operation before it made fails with
  `not_found`, one that makes an id a second time with `conflict`, also after
  that object was deleted. Every failure carries `details.op_index` (from 0),
  tells the link's own ids and leaves the diagram as it was
- Every operation is taken but `document.replace`, `objects.paste` and
  `changes.revert`, which carry whole objects with ids of their own, and
  `diagram.lock` (`invalid_request`); so are an empty list and a diagram that has objects
- A field that nothing reads fails with `invalid_op` and `details.field`, also
  beside `op` and in a position, a move, a bend, a route and a changed cell,
  where `apply`, live batches and files pass over it (AL-03.3): the writer of
  a patch follows the contract, so a misspelled field is told
- Tables and notes the link gives no position (in the operation or by a later
  `layout.move`) are laid out in the same step as `layout.auto` does, rounded
  to `snap_step`, and placed as one block beside the tables they are related
  to, else right of the others, as an import is (CV-06). A copy of a table
  counts as placed when its source is
- The Import dialog takes the same text (AL-01.4, 2026-12-29). The app makes the
  operations on a new diagram in a short session and gives its file to
  `import.parse`, so they only add to an open diagram; one without objects gets
  `patch.apply` itself, labeled "Import"
- A host can set how many bytes the operations of one patch may add, here and in
  `patch.review` (2026-12-30, `CoreEnvironment::most_bytes_added_by_a_patch`):
  the operation that goes beyond it fails with `too_large`, before a small patch
  that copies a large table again and again fills the memory. What an operation
  takes away makes no room. The server sets it to its largest diagram and the
  import limit together; the app sets none
- The core never sees the link's text, so the app checks its `version` (1, or
  left out, AL-03.4), its size and that it
  is not nested deeper than JSON messages may be. The TypeScript core answers
  `unsupported`

### Operations

| Group | Operations |
| --- | --- |
| Diagram | `diagram.update` (name, description), `settings.update`, `diagram.lock` (against changes, added 2027-01-01, DM-12), `dialect.change` (converts types, returns a report), `document.replace` (the whole document, added 2026-12-23, VH-04.2) |
| Schemas, enums | `schema.add`, `schema.update`, `schema.delete`; `enum.add`, `enum.update`, `enum.delete` |
| Tables | `table.add`, `table.update` (name, comment, color, alias, schema), `table.delete` (removes its relationships), `table.duplicate` |
| Columns | `column.add`, `column.update`, `column.delete` (removes its index parts and relationships), `column.move` (reorder) |
| Indexes, checks | `index.add`, `index.update`, `index.delete`, `index.move`; `check.add`, `check.update`, `check.delete` |
| Relationships | `relationship.add`, `relationship.update` (kind, optional sides, on delete / update, name, color), `relationship.swap`, `relationship.delete` |
| Groups | `group.add` (with member ids), `group.update`, `group.delete` (`keep_members` or `delete_members`), `group.set_members`, `group.move` (reorder, added 2026-12-02, GR-10.1) |
| Notes | `note.add`, `note.update`, `note.delete` |
| Records | `records.set` (whole table), `records.update_cells` |
| Layout | `layout.move` (many ids with x, y), `layout.resize`, `layout.collapse`, `layout.bend` (a relationship line's bend point, or null to reset it; added 2026-12-01, RL-09.2), `layout.route` (a line shaped by hand, or null to reset it; added 2026-12-04, RL-12), `layout.flow` (reverses which way a selected line's dashes flow; added 2026-12-02, RL-04.2), `layout.lock` (locks tables in place; added 2026-12-04, TB-14) |
| Bulk | `objects.delete` (mixed ids), `objects.recolor`, `objects.paste` (clipboard payload at a position) |
| Undo | `changes.revert` (takes changes back that others may have changed since, added 2026-12-27, RT-05) |

Update operations carry only the fields that change:
`{ "op": "column.update", "id": "c-new", "set": { "nullable": true } }`.

Operation rules (settled 2026-11-30, while building the TypeScript core):
- Deleting cascades to what depends on the object: a table takes its
  relationships and layout; a column its index parts (an index left with
  none goes too), relationships and sample data values; a group its layout,
  and with `delete_members` its tables and notes (`keep_members` moves them
  out); a schema moves its tables and enums to the default schema; an enum
  still used by a column is refused with `conflict` (`details.column_ids`)
- `table.duplicate` needs a new id in `id_map` for every column, index and
  check (else `invalid_op`); the copy is named like a paste (`_copy`,
  `_copy_2`, SE-03.1), keeps its schema and group, and without `position` lands 40
  right and below its source. Relationships are not copied
- `group.add` without a layout entry surrounds its members with 40 of
  padding (400 by 300 at 0, 0 when it has none); members leave any group
  they were in. `group.set_members` makes the listed tables and notes the
  only members
- `note.add` defaults: no name, empty text, the `yellow` note color, `m`
  text, 220 by 140 at `position` or 0, 0
- `check.add` takes a table or column id as `parent_id`; a check's expression
  is never empty (`invalid_op`)
- `column.update` with a new `name` writes it in the table's checks too
  (added 2026-12-24, CO-20.6)
- `records.set` and `records.update_cells` keep one value per records
  column in every row and only name the table's own columns
- `objects.delete` takes any deletable ids (tables, columns, indexes,
  checks, relationships, groups with their members kept, notes, schemas,
  enums); all must exist when it starts, and objects an earlier delete in
  the same operation removed are skipped. `objects.recolor` takes a hex
  color or null for tables, groups and relationships, and a note color name
  for notes
- `layout.bend { id, bend: { dx, dy } | null }` sets `layout.relationships[id].bend`, or with
  null puts the line back on its automatic route. It changes only the layout, so it never marks
  the schema as changed, and touches the relationship and both its tables, so the line comes
  back in `changed.upserted` (added 2026-12-01, RL-09.2)
- `layout.route { id, route: { from_side, to_side, vertical_xs, horizontal_ys } | null }` sets
  `layout.relationships[id].route`, a line shaped by hand (`06-data-model.md`, Layout section),
  rounding every x and y to a whole number; or with null puts the line back on its automatic
  route. Sides are `left` or `right` and `horizontal_ys` has one entry fewer than `vertical_xs`
  (none when it is empty); anything else fails with `invalid_op`. Like `layout.bend` it changes
  only the layout, is one undo step and brings the line back in `changed.upserted` (added
  2026-12-04, RL-12, file format version 4)
- A line has a bend or a route, never both (decided 2026-12-04, from the design preview):
  setting one removes the other, and either operation with null (Reset line) removes both and
  keeps a reversed flow, so a reset line always ends on its automatic route
- `layout.flow { id, reversed }` sets `layout.relationships[id].flow_reversed` to true, or with
  false removes it; an entry left with no `bend`, `route` or `flow_reversed` is removed, and
  `layout.bend` with null keeps a reversed flow. Like `layout.bend` it changes only the layout
  and brings the line back in `changed.upserted`, whose render data carries `flow_reversed`
  (added 2026-12-02, RL-04.2, file format version 2)
- `layout.lock { ids, locked }` sets `layout.tables[id].locked` on every listed table, as one
  undo step; ids that are not tables fail (locking a group locks its tables, which the UI
  lists). It changes only the layout. The index and the render data carry `locked`. Copies
  (`table.duplicate`, `objects.paste`) always come out unlocked (added 2026-12-04, TB-14, file
  format version 3)
- One primary key per table (added 2026-12-01, IX-02.2): `index.add` of a `primary` index,
  `index.update` to `kind: "primary"` and `column.update` with `primary_key: true` fail with
  `conflict` when the table already has a primary key (a flagged column or a primary index),
  with a message naming the table and the key it has. A batch that takes the old key off first
  passes. Files opened with two keep them, and validation reports `multiple_primary_keys`
- One identity column per table on SQL Server (added 2026-12-26, CO-07): `column.add` and
  `column.update` keep `auto_increment` and `identity` in step, whichever of them a request sets
  (`auto_increment` decides when it sets both): on is `true` with the seed and increment given,
  else 1 and 1, off is `false` with null. Turning it on fails with `conflict` when the type
  cannot count (the catalog types with `identity`, a decimal only with scale 0) or another column
  of the table is an identity; a new type that cannot count turns it off. `table.add` and
  `objects.paste` fill in the missing field and refuse nothing; validation reports
  `multiple_identity_columns`
- `dialect.change { dialect }` switches the diagram's dialect and converts it, as the design
  preview's dialect switch does (DB-14.1, added 2026-12-04). Every column type becomes the
  other dialect's nearest type from a registry of mappings per dialect pair, which follows the
  preview's lists (PostgreSQL `uuid` is `char(36)` on MySQL, `timestamptz` is `datetime`,
  `jsonb` is `json`; MySQL `int` is `integer`, `tinyint(1)` is `boolean`, `char(36)` is
  `uuid`); parameters are kept unless the mapping gives its own, and an integer type drops a
  MySQL display width (`int(11)` is `integer`). A type with no mapping is kept as it is. Known
  default functions are rewritten (`now()` and `CURRENT_TIMESTAMP`, ignoring case). Going to
  a dialect with named enums (PostgreSQL), each column's own values become a named enum of
  its own, `<table>_<column>` (`_2` and on while the name is taken, ignoring case); going to
  one without (MySQL, MariaDB), a column using a named enum gets its values as `enum(...)`
  and the named enums are removed. The diagram's `default_column_type` is converted too, and
  auto increment, unsigned and every other column field are kept. It is one undo step; the
  same dialect changes nothing, and a pair with no conversion (SQL Server, SQLite) fails with
  `unsupported`.
- The `apply` result of a batch with a `dialect.change` carries `dialect_change: { from, to,
  columns_without_exact_match }`, one entry per column whose type had no exact match:
  `{ table_id, column_id, table_name, column_name, old_type, new_type }`, types as people
  read them (`uuid`, `char(36)`, `text[]`, an enum's name). No exact match means the new type
  holds less or means something else (`uuid` as `char(36)`, `timestamptz` as `datetime`, a
  `set` as a named enum), the dialect does not know the type (kept), or it has array brackets
  the new type does not take (DB-14.2). From SQL Server an identity becomes `auto_increment` and
  is listed when its seed or increment is not 1 (`int identity(100,5)` as `int auto_increment`);
  to SQL Server `auto_increment` becomes an identity of 1 and 1. A column whose new type cannot
  count there (a decimal on MySQL, a float on SQL Server) stops counting and is listed (CO-07.6,
  added 2026-12-26)

- `document.replace { json }` gives the open diagram everything the text of a `.dbts.json` file
  holds, its name, dialect, settings, layout and `meta.created_at` too, but keeps the open
  diagram's id (Restore version, VH-04, added 2026-12-23) and leaves it unlocked (DM-12.4). The text is read as `open` reads a
  file: an older format version is upgraded, and a damaged or unknown one fails with the same
  code, message and `details.problem`. One of a newer format version that `open` would show
  read-only fails with `unsupported` ("This version was tagged by a newer app."). It is one undo
  step. Every id of the old and of the new document is touched, so `changed` lists what went in
  `removed` and every table, group and note there is now in `index`, and the schema counts as
  changed. An optional `restored_version` has the name of the version it is, as long as such a name may
  be; running it ignores that, and the others read it in a notice (RT-07.6, added 2026-12-28)

Canvas drags are local to Svelte Flow while dragging; one `layout.move` is
sent when the drag ends, so a drag is one undo step and costs one message.

## History

| Request | Result |
| --- | --- |
| `undo` | `{ revision, not_restored? }` or `invalid_request` when nothing to undo; `not_restored` lists the relationships (`{ id, name }`) that did not come back since somebody else deleted a table or a column of theirs |
| `redo` | `{ revision, not_restored? }` as `undo` answers, or the same failure |

The `history` event reports `{ can_undo, can_redo, undo_label, redo_label }`
for the Edit menu and tooltips ("Undo Add column"). A core with live editing
adds `undo_step` and `redo_step` (2026-12-30, AI-07.4): the numbers of the two
steps, left out when there is none. A step keeps its number through undo and
redo, also when its batch runs again after somebody else's, and a later step
has a larger one, so an editor can follow one step where labels are the same.

## Viewing: viewport subscription

The core sends only what the canvas needs.

| Request | Payload | Result |
| --- | --- | --- |
| `index.get` | | Light index of every object: `{ id, kind, name, x, y, w, h, group_id, color, collapsed, column_count, keys_h }` (for culling, minimap, fit to view, lasso, select all, keyboard order, the tables panel and its search). `name` is the table or group name; for notes, the first line of text, cut to 40 characters. `schema_name` is the schema shown before a table's name, null in the default schema, in a dialect without schemas and for other objects; table render data has it at every level of detail (added 2026-12-24, DB-09.3). `color` is a table's or group's color (hex or null) or a note's color name, for lists of many objects such as the several-tables Inspector (added 2026-12-02, SE-06.2); `collapsed` says a table or group is drawn as its header only (added 2026-12-02, TB-13.1, for the Inspector); `column_count` is a table's number of columns, 0 for groups and notes (added 2026-12-02, for the Tables list's closed rows, which show it as the design preview does); `keys_h` is a table's height with only its primary and foreign key columns, as Keys only draws it, with the same Show comments setting as `h` (`h` when collapsed, 0 for groups and notes; added 2026-12-04, CV-04 and CV-22, so the minimap sizes its bounds and group regions from the tables as drawn) |
| `viewport.set` | `{ rect, zoom, detail }` | Render data at `detail` for objects in `rect`, every relationship touching them, and stubs for off-screen relationship ends (see below); the core then keeps pushing updates for objects in `rect` |
| `object.get` | `{ id }` | Full detail of one object (side panel, inspector) |
| `enums.get` | | `{ enums }`: every named enum type in full (`{ id, schema_id, name, values, comment }`, in the diagram's order), each with `column_count`, the number of columns using it, for the type picker's Enums group and the Tables list's values row, which renames it and edits the values every column using it shares (added 2026-12-04, CO-09.5). The UI asks again after a `changed` event with `schema_changed` |
| `schemas.get` | | `{ default_name, schemas }`: the dialect's default schema (`public`, `dbo`; null in a dialect without schemas) and every schema outside it (`{ id, name, comment }`, in the diagram's order), each with `table_count`, for the Schema field (added 2026-12-24, DB-09.1). The UI asks again after a `changed` event with `schema_changed` |
| `render.get` | `{ scope: "all" or { ids }, detail }` | Render data for the scope with no subscription and no culling (image and SVG export, docs PDF); reports `progress` for large scopes |
| `view.set` | `{ show_comments }` | `{}`; view options that change the drawn sizes, kept for the session (across `new` and `open`). `show_comments` draws every comment under its row and the table comment under its header (CO-12.3, added 2026-12-01), so table heights in the index and render data grow; the UI asks for `index.get` and `viewport.set` again after it |
| `search` | `{ query, limit, match? }` | Matches over tables and columns with ids (command palette, search). `match` is `fuzzy` (the default) or `contains`, which keeps only names that hold the query as written, ignoring case, for the Tables list search (added 2026-12-04, NV-07.2, as the design preview matches) |

`rect` is chosen by the UI and already includes its margin around the
view. `detail` is chosen by the UI too (`11-ui-architecture.md` owns the
zoom cut-offs), so both cores render exactly the level they are asked for.

Render data depends on the level of detail (D11), three levels:
- `full` (above about 50% zoom): columns with name, type, key, nullable,
  comment flag and comment text (CO-12.1, added 2026-12-01), indexes and
  relationship anchor points
- `keys` (about 25% to 50%): name, color and only the primary and foreign
  key columns, with their anchors
- `compact` (below about 25%): `{ id, name, color, w, h, column_count,
  relationship_count }`

At every level, table render data includes `collapsed`, `column_count`,
`relationship_count` (for accessible names), `comment` (the table comment,
for Show comments; added 2026-12-01) and `group_id` (or null; the
canvas makes a table a child of its group's node, SPIKE-01), and each
relationship end says
which column it uses. The UI attaches an end to that column's handle when
the column is drawn, otherwise to the table's own handle.

Stubs: a relationship touching an object in `rect` is sent even when its
other table is outside, and that other table comes with it as `compact`
render data marked `stub: true`. The canvas needs both ends of a line to
draw it. A stub is replaced by normal render data once its table enters
`rect`.

Viewing details (settled 2026-11-30, while building the TypeScript core):
- An object is in `rect` when its box meets the rectangle; a group comes
  along whenever one of its members does
- Table render data's `h` is always the table's full height (header plus
  one row per column, the header only when collapsed), at every level of
  detail, so a table keeps its place and size when the level changes; the
  canvas draws its own rows. The heights are the canvas's own geometry
  (header 34, row 26, no row for a table without columns, as the design
  preview draws it (CV-19, 2026-12-02); `11-ui-architecture.md`,
  Performance rules), so the index boxes match the drawn tables (settled
  2026-11-30). With `show_comments` (`view.set`), a table with a comment
  adds one comment line (18) under the header and every column with a
  comment adds one under its row; the canvas draws each comment on one
  line, cut with an ellipsis, so the height never depends on text width
  (added 2026-12-01)
- At `keys`, a key column is a primary key (its flag or a part of a primary
  index) or a foreign key (a `from` column of any relationship)
- Column render data carries `indexed`: the column alone makes a plain index, the Index key
  type, so the canvas shows its icon (added 2026-12-01, IX-01.1). It also carries
  `enum_values`: an enum or set column's values (its own on MySQL, its named enum's on
  PostgreSQL), null for any other type, and its `type` writes inline values without spaces
  (`enum('draft','paid')`, `enum()` with no values yet), as the design preview draws them (added 2026-12-02, CV-19). It also carries `auto_increment` and `default` for the canvas's AI and `=` badges, `checks` (the expressions of the column's own checks) for its check badge (added 2026-12-24, CO-20.3), `identity` (`{ seed, increment }`, only on a SQL Server identity column, left out for every other) for the AI badge's tooltip (added 2026-12-26, CO-07.3), and on MySQL and MariaDB `type` ends in `unsigned` for an unsigned column (added 2026-12-02, CO-04.3, the preview's). Relationship render data
  carries `bend` (`{ dx, dy }` or null), the bend point from `layout.relationships`, so the
  canvas routes the line through it (added 2026-12-01, RL-09.2), and `route` (the hand-shaped
  route as stored, or null; added 2026-12-04, RL-12)
- An index without a name is shown as `<table>_<columns>_<index|unique|pkey>`
- `render.get` includes relationships only between tables in the scope,
  and no stubs. Unknown ids fail with `not_found`
- `object.get` serves tables, relationships, groups and notes; other ids
  fail with `not_found`
- `changed.upserted` holds render data at the subscribed `detail` for the
  touched tables, groups and notes in `rect`, with the relationships
  touching them (and stubs for their far ends). `new` and `open` end the
  subscription until the next `viewport.set`
- `search` ranks an exact name, then names that start with the query, then
  names that contain it, then names that hold its letters in order; a table
  ranks just above a column with the same score. `users.em` searches
  columns by table and column name. Scores run from 0 to 1. With
  `match: "contains"` only names holding the query count, ranked the same
  way, and a dot is matched as written. Where the dialect has schemas, a
  query with a dot also reads a table outside the default schema with its
  schema before it: `core.` and `core.users` find the table and
  `core.users.em` its column, with every `match` (added 2026-12-24, DB-09.3)

## Events (core to UI)

| Event | Payload | Used for |
| --- | --- | --- |
| `changed` | `{ revision, ids: [every object the change touched, visible or not], upserted: [render data of changed objects in the view rectangle], index: [index entries that changed, in the order of `index.get`], removed: [ids], schema_changed: bool, counts?: { tables, columns, relationships } }` (`counts` when `schema_changed`) | redraw, minimap, side panel refresh (by `ids`), status bar counts |
| `history` | `{ can_undo, can_redo, undo_label, redo_label, undo_step?, redo_step? }` | Edit menu, shortcuts |
| `issues` | `{ errors: [...], warnings: [...] }`, each `{ code, message, object_ids, suggested_link? }` (`suggested_link`, `{ table_id, column_id }`, only on `id_column_without_relationship`, added 2026-12-12, EX-12.4; debounced; sent on `new` and `open`, then whenever they change) | issue list, badges on tables |
| `dirty` | `{ dirty, since_revision }` | Save button state, autosave, leave-page warning |
| `progress` | `{ job_id, label, done, total }` | import, auto layout, export of big diagrams |
| `log` | `{ level, message }` | debug panel (development builds) |

Events are batched: the core sends at most one `changed` per animation frame
worth of work.

## Import

| Request | Payload | Result |
| --- | --- | --- |
| `import.parse` | `{ bytes, format?, dialect? }` | `{ import_id, format, dialect, stats: { tables, columns, relationships, indexes, groups, notes }, warnings, skipped, conflicts: [table names that exist], conflicting_groups, conflicting_enums }` (nothing changed yet) |
| `import.apply` | `{ import_id, on_conflict: "keep_both" or "override", position?, snap_step? }` | `{ revision, created_ids }` (one undo step, IM-03) |
| `import.discard` | `{ import_id }` | |

Large imports report `progress` and can be cancelled.

Import details (settled 2026-11-30, while building the TypeScript core):
- Importers and exporters are registries (one entry per format), listed in
  `capabilities` as `import:<format>` and `export:<format>`. Detection asks
  the importers in order: our JSON (`"format": "dbtablesketch"`), then SQL
- `dialect` in the result is the dialect the input was read as: the one
  asked for, else detected from the text (MySQL, MariaDB or PostgreSQL signs), else
  the open diagram's. SQL reads MySQL, MariaDB (its own types, MySQL's
  syntax rules; DB-11) and PostgreSQL; asking for another dialect fails with `unsupported`. When it
  differs from the diagram's dialect, the first warning says so and types are
  kept as written; our own files are converted instead (below)
- Our own files take the diagram's dialect (IM-11.4, 2026-12-23): once read,
  their types, defaults and enums are converted as `dialect.change` converts a
  diagram, and `warnings` has one line, with no line number, for each column
  without an exact match: `users.email changed from uuid to char(36), the
  nearest MySQL type`, or `customers.tags keeps text[], which has no exact match
  in MySQL`. The result's `dialect` stays the file's own. For a pair without a
  conversion (SQL Server) types are kept with the warning above.
  `import.apply` converts again when the diagram's dialect changed in between.
  The file's name, dialect and settings are never applied
- `conflicting_groups` and `conflicting_enums` (IM-11.2) hold the names the
  diagram already has, groups by name and enums by schema and name. Groups clash
  in DBML too (#1050); enums only in our own files, since those of the other
  formats join the ones with the same name
- A file from a newer format version fails with `unsupported` and one message
  that names its version and the version this app reads; an invalid one with
  `parse_error`, its first problem and JSON path in the message and all of them
  in `details.problems` (IM-11.5)
- Inputs over 10 MB fail with `too_large` before any parsing (IM-06.2); a
  format that cannot be recognized fails with `parse_error`
- `warnings` and `skipped` are `{ line, ... }` entries sorted by line
  (`line` is null when no line applies). Statements that only set up a
  session (`SET`, `LOCK`, `GRANT`, ownership, sequences) are passed over
  without a log entry; views, triggers, functions, procedures, `INSERT`,
  `COPY` data and anything else not read are listed in `skipped`
- SQL is read as MySQL, MariaDB, PostgreSQL, SQLite or SQL Server (Azure SQL
  too, DB-15.4 to DB-15.6). A script of SQL Server is cut at its `GO` lines,
  and before a line that starts the next statement, since the `;` may be
  missing; `IF`, `BEGIN`, `PRINT` and `DECLARE` are passed over as a session's
  settings are. A type the script makes itself (`CREATE TYPE ... FROM`) is
  replaced by the type behind it, with one warning per type. A computed column
  becomes a plain one with a warning: of the type its `CONVERT` or `CAST`
  names, else `sql_variant`
- A statement with more than 100 brackets inside each other, or natively with an
  expression of more than 10,000 words and signs, is not read: it is skipped with
  a warning like any other that cannot be read (AP-10.7). In the browser a chain
  that overflows the stack is skipped once it has crashed the module (CR-04.7)
- The input's bytes are UTF-8, or UTF-16 when they start with its byte order
  mark, as SQL Server Management Studio can save a script
- A foreign key to a table the input does not have is looked up on the
  canvas by name (IM-13, 2026-12-23): in the schema it is written with
  (PostgreSQL's `public`, SQLite's `main` and SQL Server's `dbo` are the
  diagram's own), else in
  the diagram's own schema, else the only table of that name in any. `warnings`
  has one line for each, with its line number: `Foreign key from orders to
  users links to the table on the canvas`, or why it was not imported (`Foreign
  key on orders refers to table users, which is not defined; ...`, `... which
  is on the canvas in 2 schemas; ...`, `Foreign key from orders to users names
  columns that do not exist (uuid); ...`, or another number of columns on each
  side). `stats.relationships` counts the links with the relationships inside
  the import. `open` has no canvas, so there each one is not defined
- `import.apply` looks these foreign keys up again on the diagram of that
  moment, without the tables Override deletes. A foreign key to a table the
  import has too always goes to the imported one. The links are made by the
  same `objects.paste`, in its `links_to_diagram`, so they are undone and
  redone with the import
- Parsing runs as a job: the first `progress` event (with its `job_id`)
  comes before any parsing, then one about every 20 ms of work, and a last
  one with `done` equal to `total`. `cancel { job_id }` makes the request
  fail with `cancelled`; so does `new`, `open` or `close` while it runs. A
  finished or unknown job id fails `cancel` with `not_found`
- `dbml` is read by the Rust core only (added 2026-12-23, #129), in
  `dbml.wasm` (D11); `core.wasm` lists the format and recognizes the text.
  The TypeScript core answers `unsupported` and does not list
  `import:dbml`, so the conformance suite skips its DBML check there
- `import.parse` works on a read-only diagram; `import.apply` refuses it
  with `unsupported`. Applying goes through `objects.paste` (Keep both
  names clashing tables `_copy`, and with `renames_clashes` the clashing groups
  and enums of our own files; Override deletes the clashing tables and groups,
  whose other members stay without a group, and gives a clashing enum the file's
  values and comment with `enum.update`, so it keeps its id, all in the same
  undo step)
- Where an import goes (CV-06, 2026-12-23): when it is applied, or opened as a
  new diagram, the tables of every format but our own are laid out by their
  relationships as `layout.auto` lays out a diagram of them alone, with the
  session's view; the parse only gives them a start order. Our own files keep
  their positions. The import then moves as one block: beside the box around
  the tables on the canvas it links to, 80 units away, on the first side of
  right, below, left and above where the block overlaps no table, group or
  note that stays (right and left level with that box's top, below and above
  with its left edge); without links, or with no side free, right of everything
  on the canvas, level with its top; in an empty diagram at (80, 80). It moves
  by whole steps of `snap_step`, as in `layout.auto` (whole units when null or
  left out), away from what it stands beside, so the space can be up to one
  step more. A `position` wins over all of this for the block's top left corner
- `open` of SQL makes a new diagram in the detected dialect, named `name`
  (default "Imported diagram"), with the import applied and no undo history;
  its `warnings` are the import log as text (`Line 12: ...`)

## Export

| Request | Payload | Result |
| --- | --- | --- |
| `export` | `{ format, scope: "all" or { ids }, options }` | `{ filename, mime, bytes }`; the bytes are a zip for formats of several files |

Formats from the core: `sql` (per dialect, optional `INSERT`s for records),
`laravel`, `laravel_blueprint`, `adonis`, `json` (our format), `dbml`,
`markdown_ai`.

Export details (settled 2026-11-30, while building the TypeScript core):
- The scope is cut like a copy (`clipboard.copy`): the chosen tables, groups
  (with their members) and notes, the relationships between chosen tables
  and the enums and schemas they use (EX-01.2). An unknown id fails with
  `not_found`, an empty list with `invalid_request`
- `sql` writes the diagram's own dialect (MySQL, PostgreSQL, and
  MariaDB with a writer of its own, DB-11.2; others fail with `unsupported`): schemas and enum types first
  (PostgreSQL), one `CREATE TABLE` per table with its keys, checks and
  indexes (PostgreSQL indexes and `COMMENT ON` right after the table), then
  `INSERT`s when `options.include_records` is true, then foreign keys as
  `ALTER TABLE`. File `<diagram>.sql`, `application/sql`
- `sql` options, each `true` or `false` (anything else fails with
  `invalid_request`; added 2026-12-06, core-handoff D16):
  `include_records` (default false), `include_drop_statements` (default
  false: `DROP TABLE IF EXISTS` for every table, in reverse order, then
  `DROP TYPE IF EXISTS` for every enum type the script creates, before the
  schemas; MySQL turns foreign key checks off around the drop, PostgreSQL
  adds `CASCADE`; schemas are never dropped), `include_comments` (default
  true; false leaves every table and column comment out) and
  `wrap_in_transaction` (default false: `BEGIN;` after the header,
  `COMMIT;` last; only where DDL runs in a transaction, PostgreSQL, and
  MySQL or MariaDB refuse it with `invalid_request`)
- An index without a name gets the generated name in SQL,
  `<table>_<columns>_<index|unique>` as the canvas shows it; one longer than the dialect allows
  (64 characters in MySQL and MariaDB, 63 in PostgreSQL) keeps its start and ends in `_` and
  the 8 hex digits of the FNV-1a hash of the whole name, so it is the same on every export and
  two long names that start alike still differ (added 2026-12-01, IX-05.1). Names the user gave
  are written as they are
- A format of several files (added 2026-12-23, EX-03) gives its exporter's
  list of paths and texts, and the request answers with one zip of them:
  `mime` is `application/zip`, `filename` the exporter's. The zip is written
  by the core itself: files stored without compression, in the exporter's
  order, names in UTF-8 with `/` between folders, each dated with the
  export's time in UTC (held between 1980 and 2107), so both cores give the
  same bytes. No files give an empty zip; more than 65,535 files or a path
  over 65,535 bytes fails with `too_large`
- Every format but `json` and `dbml` is written in `export.wasm` (added
  2026-12-23, D11; `sql` and `markdown_ai` since 2026-12-24). `core.wasm` lists them and checks the
  request (format, options, scope), then starts a job: it announces
  `progress` with a `job_id`, as an import does, and gives the host
  `{ job_id, request_id, format, scope, options, exported_at }` with the
  open document as its file's JSON, without indentation. What a format asks of its own options
  is checked where it is written. The import worker writes the export in one call, between the
  slices of a parse that is running, and the job answers with it. The answer
  and the failures are those of a core that has the exporter; `cancel`, or
  another diagram, makes the request fail with `cancelled`, and a module that
  cannot load or that stops makes it fail with `internal`
- Such a format can put its tables in the order of their foreign keys: each
  after the tables it names, the first in the document first among those
  that are free. In a cycle the first remaining table goes, and its foreign
  keys to tables still remaining are late: they are added once every table
  exists. A foreign key to its own table is never late, and a many-to-many
  relationship is no foreign key
- `laravel` writes Laravel 13 migrations (`<diagram>-laravel-migrations.zip`,
  EX-03; no options; added 2026-12-23) for MySQL, MariaDB, PostgreSQL and
  SQLite; other dialects fail with `unsupported`. The files are
  `database/migrations/<Y_m_d_His>_<what>.php`, one second apart from the
  export's time in UTC: `create_schemas_and_types` (PostgreSQL, when there
  are any), a `create_<table>_table` per table in the order above, and
  `add_foreign_keys` for late foreign keys. SQLite has no last file: its
  foreign keys may name a table that comes later. In a file name everything
  but small letters, digits and `_` is `_`, and a name used twice gets `_2`
- What Blueprint cannot write is a `DB::statement` with the SQL of the `sql`
  format: checks (on SQLite inside a raw column), enum types, an index with
  both a method and an order, length or expression, a MySQL index with a
  comment, and PostgreSQL's name of a primary key. A whole table is SQL when
  Laravel would split one of its names (at `.`, `->` or ` as `), or when a
  counting MySQL column has a key other than the primary one. A foreign key
  to its own table follows the table when the key it names is added late
- Indexes keep the names of the `sql` format. A unique column or a foreign
  key without a name gets Laravel's own, shortened like the others, with
  `_2` when it is taken. A foreign key to a table outside the scope is a
  comment at the top of its file; sample rows are not written
- `json` writes the `.dbts.json` file of the scope, as `serialize` does;
  a read-only diagram (newer `format_version`) refuses it with
  `unsupported`, since its unknown fields would be lost. Other formats
  export from a read-only diagram
- `dbml` of the whole diagram is its code as the person wrote it
  (`<diagram>.dbml`, `text/plain`, CM-10.1), brought up to date first as for
  `serialize`; a diagram without a code of its own, and a part of one, gets the
  clipboard's DBML
- `markdown_ai` with `level` (added 2026-12-29, AP-04.4): `detailed`, the
  default, is the text of the next point; `simple` keeps the name, the
  dialect, tables with their columns (name, type and key), relationships and
  enums. It leaves out the description, comments, defaults, whether a column
  is nullable, indexes, checks, groups and notes, and a line that would only
  say that something is missing. A column of a primary index keeps its `PK`.
  Another value fails with `invalid_request`. Only the Rust core knows it
- `markdown_ai` writes the schema for an AI assistant
  (`<diagram>-for-ai.md`, `text/markdown`, EX-10): the diagram's name,
  dialect and description, then the sections Tables, Relationships, Enums,
  Groups and Notes, each left out when it would be empty. Tables, enums
  (by schema, then name), groups and relationships (by their from table
  and columns, then their to table and columns) are sorted by UTF-16 code
  units, so the document's order and the layout never show. Types,
  defaults and SQL stand in code spans, names and comments are escaped. A
  foreign key to a table outside the scope keeps its target with "(not in
  this export)", and a group is listed when it holds a table of the scope,
  chosen itself or not (added 2026-12-23)
- `markdown_ai` options (added 2026-12-29, AI-10.2, MC-03.3): `with_ids`
  (default false) adds a second part, `## Ids`, behind the same bytes: one
  line for each object of the scope with its kind, its name and its id, such
  as `` - column orders.user_id: `<id>` ``. The kinds are `schema`, `table`,
  `column`, `index`, `check`, `relationship`, `enum`, `group` and `note`, the
  order that of the first part. A check without a name has its expression, a
  note its number, a note in a group the group's name, and a group with
  members outside the scope says how many. `revision`, a whole number, puts
  `Revision: <n>` above the lines; without one (a diagram in a file) the line
  is left out. With `level` `simple` only what that text shows has a line.
  Another type of either fails with `invalid_request`. The
  TypeScript core does not know them and writes the first part alone
- `markdown_ai` for an agent (added 2026-12-29, MC-03.2, MC-03.5, MC-07.5,
  MC-07.6, MC-08.2), which only the Rust core knows:
  - `tables`, a list of names, writes these tables alone, as a scope with
    their ids does. A name is a table's own or `schema.name`, with the default
    schema's name too (`public.users`). A name no table has, and one that fits
    tables of two schemas, fail with `invalid_request` and name it.
  - `mark`, a random value of 16 to 64 letters and digits from the caller,
    puts the text between two marks behind a sentence that it is data people
    typed and no instructions. When the text holds the value, the marks get a
    number behind it. The answer has at most 48,000 characters
    (`LONGEST_AGENT_TEXT`): a longer schema is answered as the names of its
    tables with their number of columns, as many as fit and how many more there
    are, with what to ask for instead.
  - `dialect_types`, a dialect, writes that dialect's column types (the fields
    of `GET /v1/data-types`), one a line, and nothing of the diagram.
- Both cores write `sql`, `json`, `dbml`, `markdown_ai` and `laravel`; the
  other framework formats are Phase 2 (`03-feature-scope.md`) and fail with `unsupported`
  until then. Images (PNG, JPG, WebP, SVG) and the docs PDF are rendered by
the UI, not the core: the UI fetches the scope with `render.get` at the
`full` level and draws it with its own SVG renderer. They are never taken
from the canvas, which only holds what is on screen
(`11-ui-architecture.md`, Image export).

## Tools

| Request | Payload | Result |
| --- | --- | --- |
| `catalog.get` | `{ dialect }` | `{ dialect, types, functions }`: the dialect's type catalog (`06-data-model.md`, Type catalog), each type `{ name, aliases, params: [{ name, required, default }], family, supports, description, is_listed? }` (`is_listed: false` marks a search only type, which the type picker shows only when the typed text matches its name or an alias, so its unfiltered list stays the design preview's; left out means listed; added 2026-12-10, DB-06.2), and the functions a default value may call (lowercase, without parentheses). Needs no document; a dialect without a catalog yet gives empty lists (added 2026-12-01, CO-03) |
| `layout.auto` | `{ scope: "all" or { ids }, label, snap_step? }` | `{ revision }`: Reset all positions (CV-05.2), applied as one undoable change named `label`. Every table and note moves to the design preview's tidy layout by relationships (shared code, `features/canvas-ui/auto-layout.ts`; table heights as in the light index, with the session's view options), each position rounded to `snap_step` (whole units when null or left out); locked tables (TB-14) stay where they are and every line with a bend or a route goes back to its automatic route. The batch is its `layout.move` and `layout.route` operations. Scope `{ ids }` takes tables, and groups for their tables (AI-06.7, 2026-12-31): only those move and only their lines go back, while every other table, every note and what is locked stays. They keep the place where they began when nothing else is there, else they go as one block beside the tables they are linked to, as an import does (CV-06). An id of anything else is refused with `not_found`, and when none of them can move there is no step. The TypeScript core lays out scope `"all"` only and refuses `{ ids }` with `unsupported` |
| `validate` | | current issues (also pushed as `issues`) |
| `clipboard.copy` | `{ ids }` | `{ json, dbml }`: the UI writes both to the system clipboard (our JSON as a web custom format for exact pasting where the browser supports it, DBML as plain text for text editors and chats; fallback in `11-ui-architecture.md`, Clipboard) |
| `diff` | `{ base: bytes, other: bytes }` | `{ added, changed, removed }`: what differs from the older file `base` to the newer file `other` (version compare, VH-05; settled below) |
| `patch.review` | `{ ops, gives_ids?, first_changes?, snap_step? }` | `{ bytes, added, changed, removed, schemas, layout_changes, edited_since, digest, new_issues, solved_issues, ops }`: what a patch would do to the open document, which stays as it is (D30, AI-08; settled below) |
| `merge.review` | `{ base: bytes, other: bytes }` | `{ merged, conflicts, other_text_changed }`: how many changes of `other` the open document would take, and what needs a choice (PG-19, D33; settled below). Changes nothing |
| `merge.apply` | `{ base: bytes, other: bytes, choices, label }` | as `apply`: the merge that `merge.review` shows as one undo step, `choices` naming `mine` or `other` for the `key` of each conflict (PG-19.5; settled below) |
| `sql.format` | `{ text, dialect, options? }` | `{ text }`: the SQL laid out anew (SQL formatter, TL-01; settled below). Needs no document |
| `patch.apply` | `{ ops, label, digest?, snap_step? }` | as `apply`: a link's operations on a new diagram, with new ids for the link's own (PG-04.3; settled in Editing), or with `digest` those of a review on any diagram (AI-08.3; settled below) |

`sql.format` (settled 2026-12-24, TL-01) changes white space and, where asked,
the case of words, and nothing else:
- `options`, each with a default: `indent` (`"2"`, `"4"`, `"8"`, `"tab"`; two
  spaces), `style` (`standard`, `tabular`), `keyword_case`, `type_case`,
  `function_case` and `identifier_case` (`as_written`, `upper`, `lower`),
  `logical_operators` (`AND` and `OR` `before` or `after` the line break; after),
  `width` (0 to 1000, the longest bracketed expression kept on one line; 50),
  `blank_lines` (0 to 5 between statements; 1), `spaces_around_operators` (true)
  and `semicolon` (`same_line`, `own_line`). An unknown option or value fails
  with `invalid_request`
- A text over the import limit fails with `too_large` before it is read; an
  unclosed string, quoted name or comment with `parse_error`, whose `details`
  are the `line` and `column` it starts at, both from 1
- It is a job in the core that has no parser: `core.wasm` checks the request,
  announces `progress` and gives the host `{ job_id, request_id, text, dialect,
  options }`, `import.wasm` formats it in one call, and the job answers. So it
  runs beside an import, `cancel` stops it, and opening another diagram does too
- `spaces_around_operators` is about operators between two values, PostgreSQL's
  comparisons (`@>`, `&&`, `~*`) too; `::` and its arrows into JSON (`->>`) stay
  as written
- Lines for the client program (`GO`, `DELIMITER`, `\connect`) and the rows of
  `COPY ... FROM stdin` are kept, and a routine or trigger keeps its own line
  breaks and indentation. A word is only told to be a keyword, type or function
  where that is sure; any other is a name
- The TypeScript core has no formatter: `unsupported`

The answer of `diff` (settled 2026-12-24, VH-05.1). Both files are read as
`open` reads them, an older format upgraded; a newer app's file is compared by
the fields this version knows. It needs no open document, and leaves the open
one, its history and its revision as they are. The caller reads versions from
storage and sends their bytes: the core knows no version ids.

- `added` and `removed` list objects as `{ kind, id, table_id?, name }`,
  `changed` as the same plus `changes: [{ field, before, after }]`. Kinds:
  `enum`, `table`, `column`, `index`, `check`, `relationship`, `group`, `note`;
  an id is unique within its kind. `table_id` stands on what is in a table
  (a column's check too), `name` is null where there is none
- `added` and `changed` follow the newer file's order, `removed` the older
  one's: enums, tables, relationships, groups, notes, as the file has them, and
  a table before its columns, indexes and checks, a column before its checks.
  What is in an added or removed table is listed too
- `changes` holds the object's own fields that differ, in alphabetical order,
  with the values as the file writes them; a rename is the field `name`. A
  table is `changed` once when anything in it was added, removed or changed,
  and a column when its checks were; with no field of its own changed,
  `changes` is empty
- `column_order`, a table's last change, holds the ids of the columns both
  files have, in each file's order, when that order differs. The place of any
  other object in its list is no difference; an enum's `values` are a field, so
  their order is
- Layout is no difference: the layout section, and `color` and a note's
  `font_size` in the schema section. Neither are the diagram's name, settings
  and `meta`. A named schema is no kind of its own: a table or enum put in
  another one has a changed `schema_id`, and renaming a schema is not listed

The answer of `merge.review` (2027-01-01, D33, PG-19). `base` is the file that
the open document and `other` both began with. The three are compared by id and
field by field, so a field added to the format is merged without a change to the
merge. The document, its history and its revision stay as they are, and no event
goes out.

- A field takes the value of `other` where the document still has the one of
  `base`; where both have the same new value there is nothing to do. What only
  one side added is in the result behind the object it stands behind there, and
  what only one side deleted is gone
- `conflicts` lists the rest, each `{ key, kind, id, name, table_name, field, row,
  before, mine, other, deleted_by, rule, also }`, all of them there and null (`also`
  empty) where they say nothing. `key` is the same for the same three documents.
  Kinds are those of `diff`, `schema` and `diagram`, whose settings are fields as
  `settings.autosave_seconds`
- A conflict is everything that stands and falls together, and its choice takes one
  side's version of all of it. So each combination of choices gives a diagram that
  fits together, and none leads to another question
- An object that one side deleted and the other changed, or named anew, is one
  conflict: `deleted_by` is `mine` or `other`, and `field` is null. What went only
  because the object did comes back with it: a column's indexes, a table's
  relationships, the columns with the type of an enum, the tables of a group. Two
  deleted objects that need each other are one conflict, which is about the table,
  or else about the one that was changed
- `also` lists what else goes with the choice, of both sides, as `{ change, by, kind,
  id, name, fields }` (`added`, `changed`, `removed`; `by` is `mine` or `other`). That
  a relationship went with its table or column is not listed
- `rule` is the code of the rule that the changes would break together, as Issues has
  it, else null: `missing_reference`, `multiple_primary_keys` (without a deleted
  object the conflict is then about the table, with `field` and `deleted_by` null and
  every change in `also`) or `relationship_column_count` (one side gave both ends
  other columns, the other changed one end). Two objects with one name both stay and
  are listed in Issues, as in RT-01.6
- A new table or note whose group was deleted stays without the group when that side
  is taken, and so does a new table or enum without its schema. A new table with the
  type of a deleted enum goes with that choice
- Sample data is merged cell by cell where all three have the same columns and as
  many rows: `field` is `records`, `row` counts from 0 and the object is the
  column. Otherwise it is one field of its table
- Places, sizes, colors, a note's text size, the order of a list and `meta` never
  ask: the document's stay where both changed. A place is taken whole, never its x
  alone, and an object with only another look is no reason to keep it when the
  other side deleted it. The text of code mode never asks either;
  `other_text_changed` says that both changed it, so comments of `other` are left out
- `merged` counts as compare does (VH-05), from the document to the result with
  `mine` for every conflict: an added or removed object once with all that is in
  it, no looks, settings or named schemas
- A file that cannot be merged fails with `merge_refused` and `details.reason`:
  `other_diagram` (another `id`), `newer_format`, `unreadable`,
  `other_is_locked` when `other` is locked and the document is not, or
  `code_has_errors` when the document's own text stays and cannot follow: it has
  errors and the merge would write relationships in the other place, or it has had
  errors since it was opened and the merge changes more than places and settings.
  Such a text would delete what was merged once it is mended. So it is too when the
  merge would take the text of `other`, that one has errors, and the document has
  another schema, name or description than `base`: the mended text would delete what
  was drawn here. With none of these changed, it is taken with its errors.
  `details.side` then says whose text has the errors, `mine` or `other`
- Both requests are answered once the text of code mode was read, as `serialize` is,
  and once the text of `other` was, where they have to know of its errors,
  and fail with `unsupported` on a diagram that is edited live
- The text stays the document's where that was changed, and the merged changes are
  written into it after the merge, as after every step. Where `other` alone changed
  it, its text is taken with its comments, and follows what only the document has

`merge.apply` (2027-01-01, PG-19.5) makes the same merge again from the same three.

- `choices` has to name every conflict of the review and nothing else, else it fails
  with `invalid_request`. It is refused as the review is, and with `locked` on a
  locked diagram. A merge that fails changes nothing and announces nothing
- It is one undo step with `label`, which goes back whole: an undo gives the document
  from before, a redo the merged one
- `changed` names only what differs: each changed object with what is in it and what
  it names, moved objects, and the tables that show a changed enum or schema
- `meta` is set as by every change

The answer of `patch.review` (2026-12-29, D30, PR-01.3, AI-08). The operations
run on a copy of the open document, waiting batches included; the document, its
history and its revision stay as they are, and no event goes out.

- `bytes` is the document with them applied, without its code mode text.
  `added`, `changed` and `removed` are those of `diff` from the document to
  `bytes`; a patch that changes nothing has all three empty
- What gets lost (AI-05.2) is what `removed` lists of the kinds `table`,
  `column`, `relationship` and `enum`: a removed table brings its columns and
  relationships along there, and a renamed object is in `changed`. So there is
  no list of its own (2026-12-31)
- `schemas` has the same three lists for named schemas, with the kind `schema`
- `layout_changes` lists what `diff` leaves out, for objects the document has
  before and after: `{ kind, id, table_id?, name, change }`, one entry for each
  object and kind of change. `change` is `position`, `size`, `color`,
  `font_size`, `collapsed`, `locked`, `line` (a relationship's shape or the way
  its dashes flow) or `order` (a group among the groups, an index among those of
  its table). So each operation a proposal may hold is listed somewhere when it
  changes anything (PR-03.5)
- `new_issues` and `solved_issues` are the issues (EX-12) the operations add and
  take away, as `validate` gives them. Two are the same when they have the same
  code and objects, whatever their message says
- `first_changes` is `{ added, changed, removed, schemas }` of an earlier review
  of the patch. `edited_since` names the objects in its `changed` lists with a
  field whose value in the document is not its `before` any more:
  `{ kind, id, table_id?, name, changes: [{ field, before, now }] }`. For
  `column_order` only the columns `before` names count. An object that is gone
  is not named, and without `first_changes` the list is empty
- `digest` is the SHA-256, in lowercase hex, of `added`, `changed`, `removed` and
  `schemas`, never of the layout. Added and removed objects count whole, but for
  `color` and `font_size`, and changed ones with both values. What is hashed is
  compact JSON with sorted keys, numbers as JavaScript writes them and each
  list as a map by kind and id, so the order of the operations makes no
  difference. The server makes the same one with the same core (PR-05.4)
- An id the document has means that object. Every other id has to be made by an
  earlier operation, and none may be made twice, also after its object was
  deleted (`not_found`, `conflict`). Ids stay as they are; with
  `gives_ids: true` each made object gets a new one
- `ops` are the operations with their ids and, last, the `layout.move` that
  places what had no position. They give the same diagram when they run again
- New tables and notes without a position are laid out and placed as one block,
  as an import is: beside the tables they are related to, else beside the
  tables of their group, else right of the diagram, rounded to `snap_step`. The
  block lies on nothing that was there, a group counting as the canvas draws
  it. A copy of a table without a position is placed too, where `patch.apply`
  leaves it 40 beside its source. Nothing that was there moves
- What `$defs/proposal` of the patch contract does not allow fails with
  `invalid_request`, a field nothing reads with `invalid_op` (AL-03.2, AL-03.3)
- A failure has `details.op_index`. Its `message` has the names of the
  document's objects in place of their ids (`users.email` for a column), and
  the ids the patch's writer chose as they were written; `details.id` is the id
- The TypeScript core answers `unsupported`

`patch.apply` with `digest` applies what a review showed (2026-12-29, D30,
AI-08.3). `ops` and `digest` are those of its answer.

- The review is made again on the document as it is, waiting batches included,
  with the ids as they are. When its digest is another one, the request fails
  with `conflict`, changes nothing and announces nothing. Somebody who moved a
  table or changed something that is not listed is not in the way
- An operation that no longer runs fails as in `patch.review`, with
  `details.op_index`: `not_found` for a table that was deleted since. So the app
  makes a new review after any failure but `unsupported`
- The document may have objects, and what `patch.review` refuses is refused.
  What has no position is placed as there; the operations of a review bring
  their places along
- It is one undo step that goes back whole or not at all, as an import
  (RT-05.5). In a live document it is sent as one batch, which the server takes
  or refuses like any other. A change of somebody else that reaches the server at
  the same moment meets it as it meets any batch (RT-01.3 to RT-01.6)
- A `digest` that is no text, `null` too, fails with `invalid_request`, so a
  caller that lost it never applies changes nobody saw. A diagram that is open
  read-only, or that this person may not change, refuses with `unsupported`
  before anything is tried

Issue codes (settled 2026-11-30, `06-data-model.md`, Validation): errors
`missing_reference`, `duplicate_table_name` (same schema, names compared
without case; in a dialect without schemas every table counts, updated
2026-12-24, DB-09.7), `duplicate_column_name`, `multiple_primary_keys` (column
flags plus primary indexes above one), `multiple_identity_columns` (SQL Server
diagrams only; object ids: the table and its identity columns; added
2026-12-26, CO-07.4), `relationship_column_count`,
`multiple_cascade_paths` (SQL Server diagrams only: a cascading foreign key
that reaches a table twice or closes a circle, where a delete that sets null
or the default goes on only by `ON UPDATE` keys; object ids: the relationship
and its `from` table; updated 2026-12-24, DB-15.8), `empty_check` (object
ids: the table, the column when the check is on one, and the check) and
`duplicate_check_name` (names compared without case; the table and its checks
of that name; both added 2026-12-24, CO-20.7);
warnings `table_without_primary_key`, `foreign_key_type_mismatch` (the
catalog types differ, an alias counting as its type's name, or the array
dimensions differ; updated 2026-12-11), `relationship_target_not_unique`, `optional_mismatch`,
`index_name_too_long` (MySQL and MariaDB 64, PostgreSQL 63, SQL Server
128), `unknown_type` (a column type that is neither in the dialect's
catalog, by name or alias, nor a named enum; dialects without a catalog are
not checked; added 2026-12-01, CO-03.3), `enum_without_values` (a column
whose enum, named or its own MySQL `enum` or `set` list, has no values;
object ids: the table, the column and a named enum's id; added 2026-12-04,
CO-09.6), and the design preview's three (added 2026-12-12, EX-12.4,
worded as its Issues panel): `id_column_without_relationship` (object ids:
the table and the column; `suggested_link: { table_id, column_id }` names
the primary key column the "Link to" fix links it to, a field no other code
sets), `foreign_key_without_index` (the table and the column) and
`one_to_one_not_unique` (the `from` table, its column and the
relationship), and `check_unknown_column` (a check names a column its
table does not have; object ids as for `empty_check`; added 2026-12-24,
CO-20.6) and `schema_not_exported` (a table outside the default schema in a
dialect without schemas, which exports without it; object ids: the table;
added 2026-12-24, DB-09.7). Every issue's object ids start with or include the table it
belongs to (a relationship issue names its `from` table, the `to` table for
`relationship_target_not_unique`; `optional_mismatch` names no table yet,
since the design preview draws no badge for it), so the Issues panel locates it and the
table shows its badge (added 2026-12-11, EX-12.2). The other catalog rule (attribute
the dialect does not support) joins later. The `apply` result's `issues_changed` says
whether this change altered them.

Clipboard payload (settled 2026-11-30): `clipboard.copy` takes table,
group and note ids (a group brings its members; other kinds are ignored;
an unknown id fails with `not_found`, an empty list with
`invalid_request`). Its `json` is
`{ format: "dbtablesketch-clipboard", format_version: 1, dialect, schema, layout }`
with the `schema` and `layout` sections of `06-data-model.md` holding only
the copy: its tables, groups, notes, the relationships between copied
tables and the enums and schemas they use. `objects.paste` recreates it
with ids the core makes (a redo makes the same ones again), the top left
of the copy at `position`; with `name_copies: true` (the editor's paste and duplicate, owner
2026-12-02, as the design preview names them) every table gets `_copy`, then `_copy_2`, even
when its own name is free; without it (imports) a table whose name is taken gets `_copy`, then
`_copy_2` and so on (SE-03.1, the design preview's names, 2026-12-02); enums and schemas join the ones with the same name or
are added; with `renames_clashes: true` (only `import.apply` sends it) an enum or
group whose name is taken gets `_copy` as tables do; a hand-shaped line's `route`
moves with the tables; a pasted table keeps its group when that group exists here.
`links_to_diagram` (only `import.apply` sends it) lists relationships whose
`from` end has the payload's ids and whose `to` end is a table already in the
diagram; an end that does not exist fails with `not_found`.
Types are pasted as they were copied.

## Code mode (Phase 2)

| Request / event | Payload |
| --- | --- |
| `dbml.get` | returns `{ text, text_revision, diagnostics }`: the diagram's DBML text (the kept `dbml_text`, or while there is none the writer's below the comment that shows the syntax, CM-14), its revision and what to tell about it; `diagnostics` is null when the text could not be read (`dbml.wasm` did not load) |
| `dbml.edit` | `{ changes: [{ from, to, insert }], editor_revision, snap_step? }`: text edits from CodeMirror on the text at `editor_revision` (a `text_revision`); returns `{ revision, text_revision, errors }` once the whole text was read again. New objects go on the `snap_step` grid |
| `dbml.close` | returns `{}`: no editor shows the text any more, so `dbml.edits` stop until the next `dbml.get` |
| `dbml.format` | `{ editor_revision }`: how the text at that `text_revision` is laid out as the writer does (CM-08); returns `{ changes, text_revision }`, changes of white space alone, and changes nothing itself |
| `dbml.locate` | `{ table: id }` or `{ position: { at, editor_revision } }`: where a table stands in the text, or what stands at a place of it (CM-07); returns `{ block, text_revision }`, `block` being `{ from, to, name_from, object }` or null, and `object` the `{ kind, id }` of a table or a relationship, null for another block and for one the diagram does not have |
| event `dbml.edits` | `{ changes, text_revision }`: edits of the text made outside the editor (a change on the canvas, an undo or a redo), one event for each step of `text_revision`; only while an editor shows the text |
| event `dbml.diagnostics` | `{ diagnostics: [{ from, to, severity, message }], text_revision }`, `severity` being `error` or `notice` |
| event `dbml.rewritten` | `{ message, text_revision }`: the whole text was written again: the kept one did not say what the diagram has (CM-03.7), or it could not follow a change by its lines |

Details (settled 2026-12-24, #291):

- `from` and `to` count UTF-16 code units, as CodeMirror does. The changes of
  one list are in text order, do not overlap and are all placed in the text
  before the list, as in a CodeMirror change set. Anything else fails with
  `invalid_request`.
- Another `editor_revision` than the text's fails with `conflict`
  (`details.text_revision`), and nothing is changed. Every `dbml.edits` the
  editor did not know has been sent before that answer, so it has what it needs
  to put it right: move the refused changes behind those edits (CodeMirror's
  `ChangeSet.map`) and send them again with the new `text_revision`. Send one
  edit at a time and keep what is typed meanwhile for the next: an edit sent on
  top of one that is then refused names a revision that is by now that of
  another text, so it would be made in the wrong place. The core reads edits
  that do wait together as one undo step. An edit that changes nothing leaves
  the revision.
- The document keeps the text at once, before it is read, and counts it as a
  change to save (`dirty`). So a failed reading loses nothing: `dbml.edit`
  fails, the text stays, and the next `dbml.get` or `dbml.edit` reads it.
- A text without errors changes the diagram as one undo step ("Edit code"),
  with the ids and places of what is still there. One that reads to the same
  diagram (a comment) makes no step. One with errors leaves the diagram as it
  is; the step that follows once it reads holds everything typed meanwhile.
- Undo and redo change the text with the diagram and leave what was typed
  since without a step. When both changed the same place, the text follows
  the diagram as after a change on the canvas.
- A change of the schema outside the text (`apply`, `import.apply`, undo) is
  answered at once. A kept text follows after the answer: the reader finds the
  smallest edits, `dbml.edits` sends them, and they belong to the undo step of
  the change, so undoing a deleted table brings its comments back. Changes made
  meanwhile come together in the next event, each still in its own step. Layout
  commands send nothing.
- A `settings.update` that changes `code_relationships` moves the
  relationships of the text to the other place in the same way, as edits of its
  own undo step (CM-13.4). One that a column cannot say, one with a comment of
  its own and one written twice stay. While the last reading of the text found
  errors, `apply` with such a change fails with `invalid_op` and changes
  nothing; every other setting, and the same choice again, is taken.
- The comment that shows the syntax is in the text of `dbml.get` alone: exports,
  links and files of a diagram without a `dbml_text` are without it. The first
  `dbml.edit` keeps the text with it, as the person's own.
- What was typed while the text follows is moved behind the edits, so neither
  is lost; where both change the same place, what was typed stays and is read
  as an edit of the diagram after the change. `dbml.edits` raises
  `text_revision`, so an edit the editor sends before it saw that event fails
  with `conflict`: send it again on the new text.
- An editor shows the text from `dbml.get` to `dbml.close`, or to the end of
  the session. Only then the text follows every change at once and
  `dbml.edits` are sent, and `dbml.diagnostics` comes after each change of the
  text. Else changes wait, each for its own undo step, until the next
  `dbml.get` or save, and nothing is read before that.
- A diagram that keeps no text (`dbml_text` null) shows the writer's. After a
  change it is written again and `dbml.edits` has the lines that differ;
  `dbml_text` stays null until the first `dbml.edit`.
- `dbml.locate` waits, as `serialize` does, until the text says what the
  diagram has, since a block is known by its name. It searches a text with
  errors too, for what can still be read of it. A `Ref` of several lines gives
  the line at the place; a `ref` on a column is part of its table's block.
- `serialize`, and `export` of `json`, wait until the text says what the
  diagram has, also for typed text that is still being read, so no file holds a
  text that is behind. When the reader fails they go on at once with the text
  as it is, and when it does not answer the core worker ends the wait after 3 s
  (`SAVE_WAIT_MILLISECONDS`). The text then follows at the next chance, which
  makes the document `dirty` again. `new`, `open` and `close` end the wait too.
- Operations never change the text, and neither do their undo and redo. The one
  that brings a text along is `document.replace` with a file whose `dbml_text`
  is not null: that text takes the place of the kept one, in the undo step of
  the change. A file without one leaves the kept text, which follows.
- When the reader fails, the changes wait for the next change or the next
  `dbml.get`, and the text stays as it is.
- `Project`: its name and `Note` set the diagram's name and description when
  they change in the text; its `database_type` only gives a notice (CM-03.8).
  When they change outside the text (`diagram.update`), the first `Project`
  follows: its name when it has one, and its `Note`, which is added for a new
  description. A text without a `Project` gets none.
- `dbml.format` is a job, so it sends `progress` and can be cancelled. The editor
  makes its `changes` as one step of its own and sends them with `dbml.edit` as
  any other; they are for the text at `text_revision`, so what was typed since
  they were asked for is mapped as usual. `changes` is empty for a text that is
  laid out already. A text with errors is refused with `parse_error` ("Fix the
  errors to format the code."), another revision with `conflict`. Lines stay
  lines but for a block's braces, which get their own; a block the app does not
  read yet keeps the spaces inside its lines, and a front matter all of its text.
- DBML that becomes a new diagram is its text, byte for byte but for a byte order
  mark (CM-09.2): `open` of `dbml`, and `import.apply` of DBML into a diagram
  without objects or a text of its own, in the diagram's dialect. Undoing the
  import leaves an empty text. A text with a mistake (a `Ref` to a table that is
  not there) is kept too and stays as an opened one does. Any other import changes
  the text as a change of the diagram.
- The first `dbml.get` after `open` compares the kept text with the diagram,
  by name and in any order. A text with errors stays as it is.
- `issues` of an edit, and of its undo and redo, comes after the answer and
  before anything of the next request: finding them takes longer on a large
  diagram than the change itself.
- A session that ends fails waiting requests with `cancelled`.

Where the text is read: the core holds the text and the schema; the reader in
`dbml.wasm` keeps only its last reading, in the import worker. The schema of
2,000 tables is 9.3 MB as compact JSON and adds a fifth to half of an edit's time, so it is
sent only when the reader does not have it (at first, after a failure, or to a
new worker). Changes of the diagram go to it as the objects that changed, and it
answers with the edits, or with the objects a typed text changed.
An edit inside one table, or of a comment between blocks, is read alone: the
reader keeps the last good text and where its blocks stand, reads the lines that
differ and gives what a reading of the whole text would. Anything another block
could depend on (a table's name or alias, a linked column, a `ref`, any other
block, a mistake) takes the whole text.
On a live server a change of the diagram reads only the blocks it concerns too: those
of the changed objects and those that name them. A changed enum, schema or dialect,
a name that stands twice and records at the top still take the whole text.
A worker replaced by a crash or an import's time limit costs one such message.

## Persistence

The core produces and accepts bytes; storage lives in the main thread
because file handles need a user gesture there.

```ts
type DiagramSummary = {
  id: string;
  name: string;
  dialect: Dialect;
  tableCount: number;
  savedAt: string; // ISO 8601, when the diagram was last saved
};

interface StorageAdapter {
  list(): Promise<DiagramSummary[]>; // most recently saved first
  load(diagramId: string): Promise<ArrayBuffer>;
  save(diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary): Promise<void>;
  rename(diagramId: string, diagramName: string): Promise<DiagramSummary>;
  remove(diagramId: string): Promise<void>;
}
```

- `rename` changes a saved diagram's name without opening it in the core
  (the diagram list): the summary and the document's `name` change, every
  other field is kept
- Failures reject with a `StorageError` whose `problem` is `full`,
  `blocked`, `not_found` or `failed`
- The port lives in `apps/web/src/lib/storage/storage-adapter.ts`
  (updated 2026-11-30 to match it)

Tagged versions (VH-01 to VH-03) have a port of their own, in
`apps/web/src/lib/storage/version-storage.ts` (2026-12-23):

```ts
type VersionSummary = {
  id: string;
  name: string;
  note: string; // empty without one
  taggedAt: string; // ISO 8601
  revision: number | null; // null in the browser
  author: string | null; // null in the browser, and when the account is gone
};

interface VersionStorage {
  tag(diagramId: string, version: { name: string; note: string }): Promise<VersionSummary>;
  list(diagramId: string): Promise<VersionSummary[]>; // newest first
  load(
    diagramId: string,
    versionId: string,
  ): Promise<{ summary: VersionSummary; bytes: ArrayBuffer }>;
  remove(diagramId: string, versionId: string): Promise<void>;
}
```

- `tag` takes no bytes: the storage copies the diagram it has saved, so a
  version is always a saved document (VH-01.2)
- A diagram that is not saved, an unknown version and a version of another
  diagram are the `not_found` problem; a name or note that breaks its rule
  (`versionProblems`, beside the port) is `failed`; in server mode a diagram
  saved elsewhere since this tab last loaded or saved it is `conflict`
- `BrowserVersions` (static) keeps summaries and documents in two IndexedDB
  stores, and `BrowserStorage.remove` deletes them with their diagram;
  `ServerVersions` (server) uses `/api/diagrams/{diagram_id}/versions`
- `AppStorage.versions()` loads the build's adapter on its first call and
  keeps it; the adapters are not part of the first load

Sharing (SH-01, D21, server mode only) has these requests:

| Request | Who | Answer |
| --- | --- | --- |
| `PUT /api/diagrams/{diagram_id}/visibility` with `{"visibility":"public"}` or `"private"` | owner | 200 `{ visibility, share_id }`; 422 `invalid_visibility` |
| `POST /api/diagrams/{diagram_id}/share-link`, no body | owner | 200 `{ visibility, share_id }` with a new share id; 409 `diagram_private` |
| `PUT /api/diagrams/{diagram_id}/share-image?revision=<n>` with an `image/png` body of at most 5 MiB | owner | 204; 409 `diagram_private`; 415 `unsupported_media_type`; 413 `body_too_large`; 422 `invalid_fields`; 409 `share_image_outdated` with the stored image's `revision` |
| `GET /api/shared/{share_id}` | anyone, no session | 200 `{ revision, updated_at, document }` with an `ETag`; 304 to a matching `If-None-Match`; 404 `not_found` |
| `GET /api/shared/{share_id}/image.png` | anyone, no session | 200 the PNG with an `ETag`; 304; 404 `not_found`, also without an image |
| `GET /api/shared/{share_id}/versions` | anyone, no session | 200 a list of `{ version_id, name, created_at }`, newest first; 404 `not_found` |
| `GET /api/shared/{share_id}/versions/{version_id}` | anyone, no session | 200 `{ version_id, name, created_at, document }` with an `ETag`; 304; 404 `not_found`, also for a missing version |

- `GET /api/diagrams/{diagram_id}` has an `ETag` (the revision, with the share id
  while it is public) and answers 304 to a matching `If-None-Match`: the owner's
  docs ask with it for a newer save (DC-01.4)
- Each entry of `GET /api/diagrams` has `is_locked`, whether the diagram is locked
  (DM-12.8)
- `GET /api/diagrams/{diagram_id}` and each entry of `GET /api/diagrams` also
  have `visibility` and `share_id` (null while private)
- A save (`PUT /api/diagrams/{diagram_id}`) answers `{ revision, updated_at,
  visibility, share_id }`, so a tab that was open while the diagram was made
  public or private elsewhere follows at its next save: the badge, the Share
  menu and the share image (SH-04.2)
- Making a public diagram public again keeps its share id; making it private
  drops it. Neither request changes `revision` or `updated_at`
- Every share id that opens nothing (unknown, malformed, old, of a deleted
  diagram) answers the same 404, byte for byte
- Making the diagram private, New link and deleting the diagram delete the
  share image, so the editor uploads it again after New link
- After a save, going public and New link the editor reads the saved document
  again, draws it in a core session of its own and uploads it with that
  revision, so unsaved changes are never in the image. One image is made at a
  time, and a newer save makes one that is not sent yet unnecessary. A failure
  says nothing; the next save sends another (SH-04.5)
- The request log writes `***` in place of a share id
- The shared view reads `GET /api/shared/{share_id}` when it opens, then every
  30 seconds while it is visible with `If-None-Match` (SH-03.6). It sends
  `HEAD /api/diagrams/{diagram_id}` once to know whether to show Open in
  editor: 200 for the owner, 401 or 404 for anybody else (SH-01.6)
- The shared view reads the version list each time History is opened, and a
  version for its page `/s/{share_id}/versions/{version_id}` or for Compare
  with current, which reads the diagram again as the current side (VH-06).
  A missing version and a diagram that is not shared say the same
- The embed reads and checks the same way and sends nothing else (SH-03.5).
  It keeps nothing in the browser: `app.html` gives it a local storage in
  the page's memory, since a frame of another site may be refused the real one
- `/s/` and `/embed/` pages open without a session and answer the same for
  every share id. `/embed/` pages send `Content-Security-Policy:
  frame-ancestors *`; every other path outside `/api/` sends
  `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`. `/s/`,
  `/embed/` and `/api/shared/` send `X-Robots-Tag: noindex`

A photo for the avatar (AC-07, D40, server mode only) has these requests, each with a session:

| Request | Who | Answer |
| --- | --- | --- |
| `PUT /api/account/avatar` with an `image/jpeg` body of at most 64 KiB, 256 by 256 pixels | anybody with an account, for themselves | 200 `{ avatar_id }`, new with each photo; checked in this order: 415 `unsupported_media_type`; 413 `body_too_large`; 422 `invalid_fields`; 429 `too_many_avatar_changes` with `Retry-After` |
| `DELETE /api/account/avatar` | anybody with an account, for themselves | 204, also without a photo; 429 `too_many_avatar_changes` |
| `GET /api/avatars/{avatar_id}` | anybody signed in | 200 the JPEG with `Cache-Control: private, max-age=31536000, immutable`; 404 `not_found` for an id that was replaced, removed or never there |
| `DELETE /api/instance/users/{user_id}/avatar` | an instance admin | 204, also without a photo; 403 `forbidden`; 404 `not_found` for no such account |

- Setting and removing one's own photo share a limit of 30 changes an hour for
  each account, counted in memory
- The admin's request writes `account_photo_removed` to the instance's audit log
  when there was a photo; what people do to their own writes no event
- `avatar_id` stands beside the name, null without a photo, wherever the app shows an avatar: in
  the `user` of `/api/auth/*` and `/api/account`, a team's members, the people of the access list,
  the Users page, everybody a discussion or a proposal names (`author`, `mentions`, `started_by`,
  `resolved_by`, `sent_by`, `closed_by`), and `joined` and `presence` of the live connection. It is
  read with the name, by a join and no request more
- A name that only stands in a sentence or a plain list has none: `user_name` of a live message, a
  version's author, the audit log, a token's owner, an invitation and the new owners of a team
- A new or removed photo is told to the person's live connections as a changed level is, so the
  others get it with the next `presence`
- The shared view, the embeds, `/v1`, MCP and mails tell no photo and no id of one (AC-07.8)

API tokens (AP-01, D29, server mode only) have these requests, each with a session and none with a
token (AP-01.5):

| Request | Who | Answer |
| --- | --- | --- |
| `POST /api/account/tokens` with `{ name, team_id, scope, expires_in_days, current_password }` | anybody with an account | 201 the token's fields and `token`, with `Cache-Control: no-store`; checked in this order: 400 `invalid_json`; 422 `invalid_fields`; 429 `too_many_sign_ins`; 422 `wrong_password` or 403 `sign_in_again`; 404 `not_found` for a team the person is not in |
| `GET /api/account/tokens` | anybody with an account | 200 a list of one's own tokens, newest first |
| `DELETE /api/account/tokens/{token_id}` | the token's person | 204; 404 `not_found`, also for another person's |
| `GET /api/teams/{team_id}/tokens` | the team's owners and admins | 200 a list of the tokens that open the team, newest first, each also with `person` as `{ id, name }`; 403 `forbidden`; 404 `not_found` |
| `DELETE /api/teams/{team_id}/tokens/{token_id}` | the team's owners and admins | 204; 403 `forbidden`; 404 `not_found`, also for a token that does not open the team |

- A token's fields are `id`, `name`, `team_id` (null for Personal), `scope`
  (`read` or `read_write`), `last_characters`, `created_at`, `expires_at` and
  `last_used_at` (null for never). Only the 201 has `token`; it is stored as a
  hash, so nothing can show it again (AP-01.2)
- Every field but `current_password` has to be in the request, a
  `team_id` of null for Personal too; `current_password` is left out by an
  account without one (TM-08.9). A field's codes are `name_required`,
  `name_too_long`, `team_id_invalid`, `scope_invalid` and `expiry_invalid`
- An expired token stays in both lists until it is deleted, 30 days after its end
- `/settings/tokens` uses the first three requests and
  `/settings/teams/<team id>/tokens` the last two (AP-01.8)

A person's own AI key (AI-13, D37, server mode only) has these requests, each with a session and none
with a token:

| Request | Who | Answer |
| --- | --- | --- |
| `GET /api/account/assistant-key` | anybody with an account, for themselves | 200 `{ providers, provider, model, key_set, uses_instance, instance_provider, rest_reason, last_failure }` |
| `PUT /api/account/assistant-key` with `{ provider, model, key?, uses_instance? }` | anybody with an account, for themselves | 200 as `GET`; 400 `invalid_json`; 409 `own_keys_off`; 422 `invalid_fields`, or `key_required` for a first key, another provider or a key that rests, without `key` |
| `DELETE /api/account/assistant-key` | anybody with an account, for themselves | 204, also without a key and while own keys are off |
| `POST /api/account/assistant-key/test` | anybody with an account, with their own key | 200 `{ model }` once the test passed; 409 `own_keys_off`, or `assistant_answering` while a question or a test of theirs is open; 422 `key_required` without a key that can be used, or `invalid_fields` with `provider` when it is off the list; 502 `assistant_failed` with `step`, `status` and `provider_code`; 503 `busy` |

- An entry of `providers` is `{ id, name, host, is_encrypted }`. `is_encrypted` is false for an address
  that begins with `http`, and nobody but an admin is told the address
- `rest_reason` is null, `own_keys_off` (also without a key), `address_gone` or `key_required`;
  `instance_provider` is `{ host, model }`, null when none works
- A changed save forgets `last_failure`; no answer ever has the key. A failed question with the key is
  kept there and not among the admin's; a failed test is not kept
- One's own key is used as soon as it is there and does not rest, except with `uses_instance`; then,
  and while it rests, the instance's provider is asked if there is one. With `uses_instance` and no
  provider of the instance nobody is asked
- `GET /api/auth/session` has `assistant` with `{ host, model, key_owner, messages_left? }`, where
  `key_owner` is `own` or `instance` and `messages_left` is never there with `own`. While own keys
  are allowed it has `can_use_own_ai_key: true` too, in place of `assistant` where there is none for
  this person and beside it with the key owner `instance`
- `POST /api/diagrams/{diagram_id}/assistant/answers` takes `key_owner` beside `provider_host`,
  `instance` when left out, and answers 409 `provider_changed` when either is another one now. A failure
  has the same code with both keys, and with one's own a sentence about the person's key
- `GET` and `PUT /api/instance/assistant` have `own_keys_allowed` and `own_key_addresses` too, a list of
  `{ id, name, kind, address, people_count }`. A `PUT` gives the whole list, with the `id` of each
  address that stays, none for a new one, and no `people_count`

The API for programs (D29, server mode only) has these requests. The file
`crates/dbtablesketch-server/openapi/v1.json` describes each answer (AP-11), and
tests compare it with the router's table and with the answers:

| Request | Who | Answer |
| --- | --- | --- |
| `GET /v1/openapi.json` | anybody, no token, also while the API is closed | 200 the file, without an envelope |
| `GET /v1/diagrams` with `limit` and `cursor` | a token with `read` | 200 `{ data, next_cursor }`; 422 `invalid_fields` |
| `POST /v1/diagrams` with one of `ddl`, `dbml`, `document` and `patch`, and if wanted `name` and `dialect` (needed with `patch`, refused with `document`), and if wanted the header `Idempotency-Key` | a token with `read_write` | 201 `{ data }`, the diagram's fields with `warnings` and `skipped`, and `Location`; 400 `invalid_json`; 403 `insufficient_scope`; 404 `not_found` when the key's diagram cannot be read with the token any more; 409 `still_creating` with `Retry-After` while the key's first request runs; 413 `schema_too_large`, `diagram_too_large` (the body, or the diagram made from it); 415 `unsupported_media_type`; 422 `invalid_fields`, `idempotency_key_reused` for another body, `invalid_schema` with `line` and `column` when known or `op_index` (from 0) for a patch, `invalid_document`, `format_too_new`; 503 `busy` with `Retry-After` when an import waited 30 seconds for its place |
| `GET /v1/diagrams/{diagram_id}` | a token with `read` | 200 `{ data }`; 404 `not_found` |
| `GET /v1/diagrams/{diagram_id}/schema` with `level`, and `format` or `Accept` | a token with `read` | 200 `{ data }`, the schema by names, or `text/markdown`, Markdown for AI without an envelope; 404 `not_found`; 422 `invalid_fields` |
| `GET /v1/diagrams/{diagram_id}/schema-full` | a token with `read` | 200 `{ data }` with `revision`, `updated_at` and `document`, the bytes `GET /api/diagrams/{diagram_id}` has; 404 `not_found` |
| `GET /v1/data-types` with `dialect` | a token with `read` | 200 `{ data }` with `dialect` and `types`, the catalog's column types; 422 `invalid_fields` |
| `GET /v1/schema-patch-contract` | a token with `read` | 200 the bytes of `schema-patch-contract.json`, without an envelope |

- With a token also 401 `unauthenticated` or `invalid_token`, and 403
  `api_closed` or `sign_in_again`; every path answers 409 `setup_required`
  before setup
- The answers for one diagram, the types and the patch format have an `ETag` and
  `Cache-Control: private, no-cache`; a matching `If-None-Match` gets 304, after
  the same checks as a 200. The tag is a hash of the server's version, the route,
  its form and level, and what the answer is made from (AP-10.1)
- With `api_requests_per_minute` set, every answer of a route with a token has
  `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`, and above
  it the answer is 429 `rate_limited` with `Retry-After` (AP-10.4). The file, an
  unknown path, another method and a closed API are not counted
- A diagram is made by the core's own requests (`new`, `import.parse`,
  `import.apply`, `patch.apply`, `serialize`), so it is what the app's import
  or link makes. The work runs on a thread of its own with a stack of a fixed
  size, takes one of the places all imports share (half the cores, at least
  one), and goes on when the client hangs up (AP-06.7, AP-10.6, AP-10.7)
- An `Idempotency-Key` counts for its token and 24 hours, and only for the same
  bytes. A request that stores nothing frees it, and so does deleting its
  diagram. Asked again, the answer has the diagram as it is now, with empty
  `warnings` and `skipped` (AP-06.6)
- The file has an example of each input, and a test sends each as it stands
- A new route needs its line in `V1_ROUTE_RULES` and its description in the file;
  a new answer field or code fails the tests until the file has it. Every answer a
  Rust test gets from `/v1` is compared with the file, in the tests' `answer_of`
- CI also fails when no test ever got a listed error code of a request
  (`scripts/ci/openapi-codes-met.ts`, AP-11.3), and from 1.0.0 on when the file
  breaks what the last stable release promised: something gone, a changed type or
  default, a narrower limit, or a request that needs more
  (`scripts/ci/openapi-breaks.ts`, AP-11.4). Adding passes

Agents connect to `/mcp` (D31, MC-01 to MC-07, server mode only). It speaks the
Model Context Protocol's revisions 2026-07-28, 2025-11-25 and 2025-06-18 over
`POST /mcp`, without sessions, and answers each request with one JSON object.
The file `crates/dbtablesketch-server/mcp/tools.json` has the name, the texts, the
input and the error codes of each tool:

| Tool | Who | The service it calls |
| --- | --- | --- |
| `visualize_schema` | a token with `read`, or anybody while `mcp_anonymous` is on | none: a link that holds the schema, nothing is stored |
| `list_diagrams`, `get_schema`, `get_diagram_link` | a token with `read` | that of `GET /v1/diagrams` and of a diagram's schema |
| `get_dialect_rules` | a token with `read` | that of `GET /v1/data-types` and `GET /v1/schema-patch-contract` |
| `create_diagram` | a token with `read_write` | that of `POST /v1/diagrams` |
| `propose_diagram_changes` | a token with `read_write` | that of `POST /v1/diagrams/{diagram_id}/proposals` |
| `get_proposal_status` | a token with `read` | that of `GET /v1/proposals/{proposal_id}` |

- In front of the protocol stand the checks of `/v1` with its JSON bodies: 403
  `cross_origin`, 409 `setup_required`, 403 `api_closed`, 401 and 429
  `rate_limited`, whose count is the one of `/v1`
- A request names its revision in `MCP-Protocol-Version`; only `initialize` and a
  notification may go without it. Another revision is 400 with `-32022`, headers
  that do not fit the body are 400 with `-32020`
- A tool answers one text of at most 48,000 characters. What a person typed
  stands between marks with a random value. A refusal is a tool's answer with
  `isError`, its code of `/v1` and what to do next
- The same call of a tool that writes, within 24 hours and with the same token, is
  one call: the second answers what the first made
- A new tool needs its entry in the file and its line in `registered_tools`; the
  tests go over every tool of the file. CI fails when no test ever got a listed
  code (`scripts/ci/mcp-codes-met.ts`)
- CI connects the official TypeScript clients of the newest revision and of
  2025-11-25 to the built server, and runs the official conformance suite in each
  revision (MC-01.3). What the suite asks for and this server does not have stands
  with its reason in `scripts/ci/mcp-conformance-left-out.json`

Snapshot links on a server (PG-05, PG-07, D22) have these requests, neither with
a session:

| Request | Answer |
| --- | --- |
| `POST /api/snapshots` with the document as its body | 201 `{ snapshot_id }`; checked in this order: 403 `playground_closed`; 429 `too_many_snapshots` with `Retry-After`; 413 `diagram_too_large`; 422 `invalid_document` or `format_too_new`; 422 `table_cap` |
| `GET /api/snapshots/{snapshot_id}` | 200 `{ created_at, document }`; 410 `snapshot_expired`; 404 `not_found`, the same for an unknown and a malformed id |

- The document is answered as it was sent, but for a byte order mark and white
  space around it. No other method changes a snapshot (405)
- Only a snapshot that is made counts for the 30 an hour of a client address.
  The count is in memory; the address is never stored or logged, and the
  request log writes `***` in place of a snapshot id
- A snapshot expires 30 days after it was made, and a year after its last
  opening. The date is always stored and counts only while the instance setting
  `snapshot_expiry` (off by default) is on. An expired snapshot's document is
  deleted when somebody opens any expired snapshot or makes a new one; its id
  stays and answers 410, also after the setting is turned off
- A closed playground makes no snapshots but still opens the ones made before
- `/snapshot/{snapshot_id}` pages open without a session and answer the same for
  every id. They and `/api/snapshots/` send `X-Robots-Tag: noindex`,
  `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`

| Implementation | Mode | Notes |
| --- | --- | --- |
| `BrowserStorage` | static | IndexedDB; Save writes here |
| `FileStorage` | static | Save to file: File System Access API where supported, download elsewhere; writes a linked diagram's file on Save (PG-09.5 to PG-09.8) |
| `ServerStorage` | server | REST API (SV-06); while `dirty`, autosave about a second after editing stops and at least every `autosave_seconds` (DM-03) |
| Cloud providers | static, server | Phase 5, after the stable release (D19): one adapter per provider in a registry (PG-12 Google Drive, PG-13 OneDrive and SharePoint, PG-14 Dropbox, PG-15 GitHub), each linked like a file |

Save flow: UI calls `serialize`, passes the bytes to the adapter, then marks
the revision saved (`dirty` clears).

Linked files (PG-09.5 to PG-09.8, Chrome and Edge): browser storage keeps
each linked diagram's `FileSystemFileHandle` (handles can be stored in
IndexedDB) and the file's `lastModified` from the last read or write. Save
writes browser storage first, then the linked file; a refused permission
or a missing file leaves the browser copy saved and reports that the file
was not written. A `lastModified` newer than the stored one means the file
changed on disk, and the editor asks before writing (PG-09.7). The link is
not part of the `.dbts.json` file or the core's document. Save requests
the write permission (`createWritable`) on the click, before `serialize`,
since the prompt needs the click's user activation (PG-09.9). Autosave
(PG-17) uses the same path after editing stops and never prompts.

## Live editing (Phase 3)

Decision: D26 in `04-decisions.md`. Criteria: RT-01 to RT-07.
A plan until it is built: names may still change in the building tasks, the
rules may not without a new decision.

The core has no socket. `LiveConnection` (main thread, an adapter beside
`StorageAdapter`) carries messages between the core worker and
`GET /api/diagrams/{diagram_id}/live`.

| Core request / event | Payload |
| --- | --- |
| `live.start` | `{ revision, access }`: the open document is the server's at that revision (`access` is `view`, `comment`, `edit` or `admin`). From here `apply`, `undo`, `redo`, `import.apply` and code that reads without errors also make `live.send`. An editor that shows the code of a diagram with a text asks for it again (`dbml.get`) |
| `live.receive` | `{ message }`: a `batch` or `refused` from the server. Takes the waiting batches back, runs it, runs them again, and sends one `changed` for all of it. Answers `{ revision, not_applied, is_own, own_step, replaced }`, below |
| `live.expect_own` | `{ batch_id, label }`: the server makes the batch with this id for this tab (an applied proposal, PR-04.4). Once it comes by `live.receive`, it is an own undo step with the label that goes back only whole, and the answer has `is_own` and the step's number as `own_step`. A `label` of null takes it back. A batch that never comes changes nothing, and opening a document forgets it |
| `live.stop` | keeps the document and the waiting batches, for Save as a copy and for coming back |
| `live.read_waiting` | the waiting batches for the recovery draft, oldest first: `{ changes }`, each `{ message, label, turned, written_text }` with the `message` as `live.send` has it and the rest as in `not_applied`. Typed code that no batch has is beside them as `unsent_code`: `{ text, changes }`, the text it was typed in and its changes of that text; left out without any |
| `live.read_code_edits` | how the text in the editor differs from the server's, by which a place in one is found in the other (RT-02.4): `{ revision, text_revision, changes }`, the revision of the server's text, that of the editor's as in `dbml.get`, and what makes the second of the first: the waiting batches and the code that no batch has. `changes` is null while nobody can tell, since the diagram keeps no text behind a waiting batch |
| event `live.send` | `{ message }`: a batch for the server |
| event `live.waiting` | `{ count, has_unsent_code }`, when it changed: `count` batches the server has not confirmed; `has_unsent_code` when typed code stays here, since it has errors or the server refused it. The save status shows both |

- **`not_applied`** lists the own batches that are gone with the message, as
  `{ batch_id, label, code, message, details, is_code_kept }`: the refused one, and each that
  no longer runs behind the batch that came in. `label` is that of its undo
  step, which is gone too. `details.user_id` is who changed what it needed,
  which can be the person's own id when it was another tab. The `refused` that
  the server then sends for the same batch changes nothing and answers an empty
  list. When the server took such a batch after all, it comes back as a
  `batch` like those of others. For the notice it also has, each only when there is one:
  `turned` (`undo` or `redo` of the step with the label), `deleted` (what somebody else
  deleted that it needs, or the `diagram` when another document took its place) and
  `written_text` (the longest text the person wrote in it). `message` has names in the place
  of ids, but for `not_found`
- **`is_own`** is true when the batch is an own one, and **`replaced`** is the `replaced` of the
  message in words, left out when it is empty: `{ user_id, object, field, column, row, before,
  after, deleted, names }`. `before` is the value that went and `after` the one in its place, as
  the file has them, `names` those of the ids in them, and `deleted` what went with the change. An
  object is `{ kind, name, table }`, named as before it went
- **The code in the editor** is the server's text with the edits of the waiting
  batches on top, and above them the code that no batch has. A batch of somebody
  else's goes in at the bottom, and what stands above is moved by the rules below,
  also while it has errors; `dbml.edits` tells the difference.
  - Code without errors becomes one batch, a comment too. Code with errors is not
    sent; once it reads, also through somebody else's change, all of it is
  - The confirmed batch takes the place of what was made of the code here. When
    both are the same, neither `dbml.edits` nor an id in `changed` is sent
  - A change on the canvas gets its edits from the server. No code is read, and
    `serialize` waits, until they are here. Without a connection the reader makes
    them. An editor without the code open asks no reader for anything
  - Refused code goes out of the diagram and stays in the text (`is_code_kept` in
    `not_applied`). It is not sent again before more is typed (`dbml.edit`), and
    neither is code that replaced the same text as somebody else's change
  - A refusal with `can_be_sent_again` is not told: the same `batch_id` is sent
    with the code where it belongs now. That happens only when a batch came in or
    an own batch before it went since the last try. Else the server would refuse
    it for ever, so it is a refusal as any other, and the code stays
  - When the text is behind the diagram, the editor of whoever may change it sends
    a change of nothing (`settings.update` of no setting), with which the server
    writes the text again
- **`changed`** has no ids when only a confirmation came in, and leaves out the
  waiting batches that did the same as before
- **`dirty`** is true while a batch waits, and a batch of somebody else does not
  set it. `meta.updated_at` is the time of the last batch in the document;
  `meta.app_version` stays as it is on a live document
- **Coming back**: after `live.stop` the changes go on waiting without
  `live.send`. The next `live.start` needs the revision of the last batch
  received (`conflict` when it is another one) and sends every waiting batch
  again under its first `batch_id`. While connected, `live.start` only takes
  the new `access`; with `view` and `comment` a change is `unsupported`
- **A page that is gone** leaves its waiting batches in the recovery draft, under the diagram and
  the account (`kept-changes.ts`); the core of the next page knows nothing of them. That page
  joins from the lowest `base_revision` among them, though its document is newer: the missing
  batches tell by their `batch_id` which of them the server has, and those up to the document's
  own revision do not go to the core. The others are offered to the person, or sent without a
  question after a crash of the core and after an update of the server, each as it was, and come
  in as batches of somebody else's do. When the server answers that `join` with `reload_needed`
  they are too old: the page joins again from its own revision, and only the whole document of the
  draft can be opened
- **After an update of the server** (`reload_needed` with `app_version`) nothing can be sent any
  more. The draft is written before the page is loaded again
- **After more than 24 hours** with changes that wait the editor asks (Reload or Save as a copy)
  and sends nothing; without any it loads the diagram again by itself
- **When a batch cannot be followed** (`conflict` for a missing one, `internal`
  for one that does not run here) `live.receive` fails, the document stays as it
  was, and the editor has to load it again
- **Undoing a Restore** sends the document before it as a `document.replace`,
  only while nobody else changed anything since
- **Numbers**: a core with live editing reads every number exactly as it was
  written (`serde_json`'s `float_roundtrip`), or copies would differ in the last
  digit of a place on the canvas

**The handshake** answers in this order: 401 without a session, 403
`cross_origin` when `Origin` is missing or not the instance's, 404 `not_found`
without a level as for an unknown id, 426 `upgrade_required` to a request that is
no WebSocket, 429 `too_many_connections` to a person who has 50 connections to the
diagram or 200 in all on this server, else 101.

Messages on the socket are JSON texts with a `type`. One that is not exactly as
below (a field missing, unknown or of another kind, a `batch_id` that is no UUIDv7
in lower case, both or neither of `operations` and `code_changes`) closes the
connection with 1008.

| From the editor | Fields |
| --- | --- |
| `join` | `revision` (what `GET` answered or the last one received), `app_version` (the version of the app in the browser, which has to be the server's, below) |
| `batch` | `batch_id` (UUIDv7), `base_revision` (the last revision received), and either `operations` with `created_ids`, or `code_changes` (as `dbml.edit`'s `changes`, placed in the text of `base_revision` with the batches of `own_waiting` made) with `own_waiting` (`[{ batch_id, code_changes }]`), `created_objects` (`[{ id, kind, name }]`) and, for an undo or a redo of typed code, `reverts` (`{ mode, changes }`), below |
| `presence` | `cursor` (`{ x, y }` on the canvas, or null), `selection` (ids), `code_selection` (`{ from, to }` or null), `code_revision` (the revision of the text that `code_selection` is placed in, null exactly when that is), `view` (the visible rectangle `{ x, y, width, height }`, or null), `place` (what the person has in front of them: `canvas`, also beside the code, `code` alone, `docs`, or `other`, such as two versions side by side), `is_presenting` (true or false), `following` (the `user_id` of the person they follow, or null; not empty and at most 36 bytes; the server passes it on without looking for the person) |
| `drawing` | `at` (when it was sent, in milliseconds on a clock of the editor's own that begins with its sharing, from 0 to 1e9) and `steps`, what the person draws while presenting (RT-09, below) |

| From the server | Fields |
| --- | --- |
| `joined` | `revision`, `access`, `connection_id`, `user_id` (the person's own, by which the editor knows whether the same account signed in again), `people` (everybody who is here, in the order of joining, this connection last, each as in `presence`), `discussion_count` (below); the missing batches follow |
| `reload_needed` | the batches after the editor's revision are gone (after 24 hours, or earlier when those after them take 24 MiB), or the revision is unknown; `app_version`, the server's, only when the app in the browser has another one |
| `batch` | `revision`, `batch_id`, `connection_id`, `user_id`, `user_name` (their name when it is told, also for the missing ones after `join`; null for a deleted account), `operations` or `schema_change`, `code_changes`, `is_code_written_again`, `created_ids`, `updated_at`, `replaced` (`[{ user_id, id, field }]`, values of others set at the same moment, below); the sender gets it too, as the confirmation |
| `refused` | `batch_id`, `code`, `message`, `details` (with `user_id` when somebody else's change is the reason) |
| `access` | `access`, the new level; the same one again when somebody made the diagram public or private or gave it a new link, which the editor then asks for, and after a `refused` with `forbidden` |
| `presence` | `people`, every other connection that came or changed, whole: `connection_id`, `user_id`, `name`, `avatar_id` (A photo for the avatar, above), `access`, `is_guest` and the eight fields of the editor's `presence`; `left`, the `connection_id` of each that is gone |
| `drawings` | what is new of the others' drawings, only to somebody who presents: `is_first`, `people` (`[{ connection_id, at, steps }]`, `at` that of the last message in it, on the clock of that editor), `left` (the `connection_id` of each that shares nothing any more), below |
| `drawing_refused` | `code`, `stroke_ids` (the strokes a step was refused for, empty when nothing of the message was taken), below |
| `discussion` | something in a discussion changed (below) |
| `discussion_count` | `discussion_count` alone: another server on the same database stored something in the discussions (below) |
| `discussion_read` | `thread_id`, `last_read_number`, both null after Mark all as read: only to the same person's connections (below) |
| `proposal` | `proposal_id`, `change` (`sent`, `applied`, `declined`, `reopened`, `deleted`), `user_name` (of who did it), `open_count` (Phase 4, PR-02.2), counted once the write is stored, so the last one told is the newest. An expired proposal tells nothing, and a write that another server on the same database took is not told either. It is not kept: the editor reads the list again after `joined` |

- **Undo** is a batch with one operation, `changes.revert { changes, mode }`.
  A change is `{ kind, id, field, before, after }`, an object that came or went
  `{ kind, id, parent_id, position, before, after }` with the whole object or
  null; the changes are in the order they were made. `field` is the field's
  name in the file format, or `position` (in the object's list), `layout` (its
  place on the canvas or the shape of its line, whose fields go back one by
  one, as those of `settings` do) or `cell` (with `row` and `column_id`); a
  column's `checks` go back check by check. With `mode` `fields`
  each field goes back where its value still is `after`, and the others stay;
  with `whole` one that is not fails the batch with `conflict`. An object
  goes away only as the step left it and while nothing of somebody else's names
  it; one that stays, stays whole, with its place and the members and lines the
  step gave it. An object comes back at its position, or at the end when the
  list is shorter, but not while one of its ids is in the document again. A
  relationship without both ends stays away; a group or a schema that is gone
  is cleared, a column whose enum is gone gets the default column type, and
  indexes and sample data leave out columns that are gone. What a change would
  put back has to follow the file format, else the batch fails with
  `invalid_op`. Redo is the same with
  `before` and `after` exchanged, of what the undo took back and nothing else.
  Restore, an import and a dialect change use `whole`; a restore keeps no copy
  of the document it made, so any batch of another person since refuses it. When nothing is left to take back the batch
  fails with `conflict` too, and the step is passed over. `conflict` names the
  object in `details.id`, with `details.kind` when it is an added object that
  stays. `undo` and `redo` add `details.user_id`, who changed it, and for a
  step that goes back only whole `details.whole`: `diagram` for a restore,
  else `step`.
  The TypeScript core answers `unsupported`
- **Undo of typed code** is a batch of `code_changes` that takes one's own
  characters back (a redo makes them again) and leaves what others typed since. The
  server reads the text it makes as that of any typed code, and refuses it with
  `code_conflict` when it has errors. `reverts` has what the step changed in the
  diagram, in the form of `changes.revert`: the server takes that back beside the
  document and reads the text against the result, so an object that comes back has
  its id, its place and its sample data. The text decides wherever the two differ.
  When somebody typed over the characters, `undo` fails with `conflict` and the
  step is passed over. A refused undo leaves the text as it was before it
- **`created_ids`** are taken in order. When running a batch needs others (a
  dialect change that met a new column), the server's list in `batch` counts,
  and the sender runs its batch again with it. New objects of typed code take
  the sender's id for the object of that name: `created_objects` has them in the
  order the sender's reader met them, with what the text calls each (`tags`,
  `tags.id`, for an index without a name `tags.(id, name)`). The server's
  `created_ids` are those it used
- **`created_ids` come from a browser**: a batch that gives a new object an id the
  document has is `refused` with `conflict`
- **`replaced`** compares the fields a batch wrote with those of the batches after
  its `base_revision`, and names the last person who had set each. `field` is a
  field's name as in a change of `changes.revert`, `settings.` and the name for one
  of the settings, `cell` with `row` and `column_id`, or null for an object they had
  added that went with this batch. Layout is not in it, nor what the core changed by
  itself (a check that follows a renamed column)
- **`code_changes` of a `batch`** are the edits that make the DBML text follow it, as
  `dbml.edit`'s `changes`, placed in the text that the `operations` leave: the text
  before the batch, or that of the new document after a `document.replace`. The list
  is empty when the text says the same as before, and null when the diagram has no
  text, which stays so. Whoever gets the batch makes the edits and reads nothing;
  a batch without them is `unsupported` on a diagram with a text, and one whose
  edits do not fit the text is `invalid_op`
- **A text that did not say what the diagram has** when the server opened it is
  written again (CM-03.7) by the edits of the first batch, whatever that batch is.
  A text with errors stays, with empty `code_changes`, until code without errors
  comes. A diagram that no text can say (two tables of one name) keeps its comments
  and has a text with that error until a batch mends it
- **`is_code_written_again`** is true when the server wrote the whole text again, so
  its comments are gone (CM-03.7); the editor tells the person with `dbml.rewritten`
- **A `document.replace`** beside other operations is `unsupported` when either
  document has a text, but a `diagram.lock` may follow it
- **A locked diagram** refuses every batch with `locked` but the one that is only
  `diagram.lock` (DM-12.6). Waiting batches that a lock comes before are in
  `not_applied` with the code `locked`, typed code with the longest text of it in
  `written_text`, and `details.user_id` is who locked. Code that was not sent stays in
  the text (`has_unsent_code`) and is sent after unlocking. The server's own refusals of
  such a batch say `diagram_locked`
- **An app of another version** cannot join: `reload_needed` then has the server's
  `app_version`, and the editor loads its page again, not only the diagram. Every copy
  of a diagram writes the first text itself (The first code, below), and a tab from
  before an upgrade would write another one
- **A whole document saved over REST** (`PUT` with `base_revision`, by an editor
  without a connection) takes its place in the same order: while somebody is
  connected it reaches everybody as one `batch` with a `document.replace`, whose
  `connection_id` is null and whose `user_id` is who saved. A `base_revision` that
  is not the current one answers 409 `revision_conflict`, changes nothing and is
  told to nobody. A document that locks brings its `diagram.lock` after the
  `document.replace`, and one that differs from the diagram in nothing but the lock and
  `meta` is the `diagram.lock` alone. Any other answers 409 `diagram_locked` on a locked
  diagram, connected or not (DM-12.6). Those connected to another server than the one that took it get
  `reload_needed` when nobody was connected to that one
- **Tagging a version** (`POST /api/diagrams/{diagram_id}/versions`) without a
  `revision`, or with null, tags the diagram as it is then and names the revision
  in the answer; it never answers `revision_conflict`
- **The same batch twice** (`batch_id` is known) is answered with the `batch`
  message of the first time and changes nothing, also when the sender may only
  view by now
- **A batch whose `base_revision` cannot be compared** (the batches after it are
  gone, or the diagram never had it) is answered with `reload_needed` and changes
  nothing, and so is every batch of an editor that has not joined, or not since it
  was told to load the diagram again. Everybody gets `reload_needed` when the
  diagram changed in a way that no batch tells; no batch follows it until the
  editor joins again
- **Two servers**: a batch that another server came before runs again on the
  newer document, five times at most, then it is `refused` with `conflict` and can
  be made again. When storing fails the sender gets no answer and the connection
  closes, since the batch may be stored: it is sent again after coming back
- **Code**: the server moves `code_changes` behind the changes after
  `base_revision`, reads the text and derives the schema change. A text that
  then has errors is `refused` with `code_conflict`. A `batch` of operations
  carries the text edits the server made of it, so an editor without the code
  open never loads `dbml.wasm` for it
- **`own_waiting`** has every batch of the sender that the server had not confirmed
  when the code was typed, oldest first, with how it changed the sender's text (null
  when the diagram has none). When one of them was refused, nobody has the text that
  the code was typed in, and it is refused too
- **How code moves**: nothing that anybody typed is dropped.
  - Of two inserts at one place both stay, the earlier batch's first
  - Text typed in a place that another deleted stays there as whole lines. When it is
    less than a line it would run together with other text: `code_conflict`
  - The same text replaced by the same text counts once. Replaced by two different
    ones, or typed in while another replaced it: `code_conflict`
  - Whoever replaced more than another deleted of it, has written all that is there
- **The `batch` of typed code** has the `code_changes` as made on the server's text and
  `schema_change`: `{ schema: { set, removed, orders }, name, description, layout }`,
  without what stays as it is. `set` has the objects that are new or not as they were,
  tables whole, `orders` the ids of each list whose order changed, and `layout` the
  places of what came (null for what went). A copy makes both and reads nothing
- **`code_conflict`** has `details.diagnostics`, the errors of the text with the code
  moved into it (empty when it could not be moved), and when a batch after
  `base_revision` is the reason `details.user_id` and, when a name tells which,
  `details.object`: `{ id, kind, name, table, change }` with the `table` of a column and
  `change` `added`, `deleted` or
  `renamed`. Code that had errors before it was moved has neither. With
  `details.can_be_sent_again` only its place could not be told: the editor moves it
  behind the batches it has got since and sends it again, when there are any or an
  own batch before it was refused
- **The first code** of a diagram without a text is placed in the one that an editor
  shows for it: the comment with the syntax and the writer's text. So are the
  `code_changes` of its `batch`, and every copy writes that text itself, so all have
  to run the same version of the writer, which `join` sees to. The server stores the
  text with the batch, so that a later version can run it. Two people can do this at
  the same moment; after a change of the diagram by somebody else, but for its layout,
  the code has to be sent again (`can_be_sent_again`)
- **Code for a text that is behind the diagram** is `refused` with `conflict`, since it
  would take back what the diagram has and the text does not. The next batch of
  operations writes the text again
- **Refused** codes: those of the core, `forbidden` (the level), `diagram_locked` (in
  place of the core's `locked`), `code_conflict`
  and `diagram_too_large`
- **The order of what an editor is told**: `joined`, the missing batches, then
  everything else as it happens. An answer to its own batch comes after all that
  happened before it, so the change that is the reason for a `refused` is there
- **Presence** (RT-02) is stored nowhere and has no revision. It goes beside the queue of batches:
  for each connection the server only notes who is new to it, and writes one `presence` with them
  as they are then, when no other message waits and at least 50 ms after the last one. So older
  positions are dropped and batches never, and nobody is closed with 4408 for the pointers of
  others. One's own entry is only in `joined`. A connection in both `left` and `people` has joined
  again, so `left` goes first. A connection is here from `joined` until it ends, joins again or is
  told `reload_needed`, whatever its level and also when it sends no `presence`, as the docs do;
  it has an empty position until then. The name, the photo's id and `is_guest` are read with
  `joined` and when the server is told of a change of access or of the photo, and the level is the one the connection was told.
  The server names no color
- **Drawing together** (RT-09, D39) is stored nowhere either, and is in no log line. `steps` are, each
  with its `kind`:
  - `sharing` `{ is_on }`, only from the editor: the toggle. On begins with nothing, also when it was
    on; off takes everything away
  - `put_stroke` `{ stroke, before }`: a stroke that is new, or takes the place of the one with its
    id. It goes right under the stroke `before`, and on top with null or when there is none. A stroke
    is `{ id, tool, color, width, points, text }`: `tool` `pen`, `highlighter`, `arrow`, `box` or
    `text`, `color` `red`, `blue`, `green`, `amber` or `ink`, `points` at least one, `text` only for
    the tool `text`, passed on as it is
  - `add_points` `{ id, points }`, `move_stroke` `{ id, x, y }` (how far), `remove_strokes` `{ ids }`
  - `laser` `{ laser, way }`: `laser` is `{ x, y, color, size, at }` with `size` `thin`, `medium` or
    `thick`, or null; `way`, left out when empty, has the places it came by since the last one told,
    the oldest first and at most 31, each `{ x, y, at }` on the clock of the message. An editor tells
    places at least 24 ms apart
- **Who shares and who is told**: the server takes a `drawing` only from a connection whose last
  `presence` had `is_presenting` true, after a `sharing` that is on, whatever the level. Before that,
  and for a stroke that is not there, a step changes nothing and has no answer, so the `presence` goes
  first. Drawings go when the toggle goes off, `is_presenting` is false, or the connection ends, joins
  again or is told `reload_needed`. Only connections that present are told, and never of their own
- **`drawings`** goes beside the queue of batches as `presence` does, at most every 50 ms: the server
  notes what each editor has of each drawing and writes the steps from there to what is shared then, so
  points are added from the number the editor has, and of the laser the places it has not been told, of
  the last 32. Whoever comes later is told only where it is.
  A message tells at most about 128 KiB of the server's memory, near 8,000 points; the rest is in the
  next ones. The first one after beginning to present has `is_first` and comes also when nobody
  shares: whatever came before it is void. `left` goes first, and a connection in both has begun to
  share anew; one with empty `steps` only began to share. It can come before the `presence` that has
  the person
- **How drawings are played** (RT-09.9, RT-09.10, `drawing-glide.ts`): an editor shows what comes 140 ms
  after it was drawn beside the time that the quickest messages take, and up to 150 ms more when some
  of the last 30 came later than others, so a late message stops nothing. The points of a message are
  spread over the time since the one before. After a gap it goes on from where it stopped, faster until
  it is there. With reduced motion all is where it goes at once. A message that the network cannot take
  yet is tried again every 20 ms
- **Bounds of drawings** (RT-09.7): 500 strokes, 5,000 points in one, 2,000 characters in a text,
  512 KiB of the server's memory for a connection (16 bytes a point, 160 a stroke and its text), 64 KiB
  for a message, and 20 messages a second with up to 200 at once after the network stood still. Beyond
  one the answer is `drawing_refused` with `too_many_strokes`, `stroke_too_long`, `text_too_long`,
  `too_much_drawn`, `message_too_long` or `too_many_messages` (told once until one is taken again), and
  the connection stays. Each step is taken or refused by itself, and what was shared before stays. A
  stroke whose points were refused has ended: it gets no more until it is put again. An id that is
  empty or over 36 bytes, a width below 0 and a number beyond 1e9 close with 1008
- **Several servers** on one database tell each other neither presence nor drawings
- **Session and level** are asked again every 30 seconds, and the level with each
  `join` and `batch`. An open connection does not renew the session. Whatever changes a
  level or a photo or ends a session on this server tells its connections to ask at once, by one
  call of the port `AccessChanges` after its transaction (`features/access/access_changes.rs`)
- **Without edit** the editor sends nothing: what waits when the level drops, or is
  `refused` with `forbidden`, stays in the document after `live.stop`, while `live.receive`
  goes on with the changes of others. With edit again `live.start` sends it
- **Close codes**: 1001 the server stops, 1008 a message that cannot be read, 1009
  too large, 1011 the server failed, 4401 no session, 4404 no diagram or no access
  to it, with the text `deleted` beside the code when the diagram was deleted, 4408 too slow to receive. After 1001, 1011, 4408 and a lost network the
  editor connects again, and after 1009 too, without the batch that was too long: the
  core gets a `refused` with `diagram_too_large` for it from the editor itself. So it does
  when the network is lost three times with the same batch of over 1 MiB on its way. After
  1008 it does not connect again before the next load, and after 4401 once the same
  account has signed in in this browser
- **The docs** of a signed-in person join too, send nothing, and read the diagram again
  (`GET` with `If-None-Match`) when a `batch` comes, at most once a second
- The server sends a ping every 19 seconds and drops a connection that has not
  answered two, so somebody whose network is lost is gone for the others within 60
  seconds, the server's rounds of one second included (RT-02.8)
- **Reading code** happens beside the threads that answer requests, at most as many
  whole texts at once as the machine has processors less one, and at least one. A
  change on the canvas whose text was read already does not wait for them
- **Limits**: a batch whose `operations`, or whose `code_changes`, `own_waiting`,
  `created_objects` and `reverts` together, are longer than
  `DBTABLESKETCH_MAX_DIAGRAM_BYTES`, or after which the document would be, is
  `refused` with `diagram_too_large`; one that makes the document no longer runs
  in any case. A `presence` has at most 1,000 ids, none of them empty, a `from` that is not
  behind its `to`, and no negative size or revision, else 1008; about 400 ids of the usual
  length fill the 16 KiB. A `presence` over 16 KiB closes with 1009, and so does any message
  more than 1 MiB over the limit of a batch. The server stops reading at the start
  of such a message, so a browser still sending it may see a lost connection
  instead of the code: the editor must not send the same message again and again
- **Too slow** (4408) is an editor for which more than 1,000 messages or 16 MiB
  wait. One message alone may be longer, and the batches missed before `join` do
  not count. Joining again while those still wait closes with 4408 too
- **When the server stops** each connection gets the answer to the batch it is at,
  then 1001. Batches behind that one are not taken and get no answer
- **How fast**: `live` in `performance-budgets.json` holds the way of one change to the
  other's screen (RT-01.2) and the main thread's tasks while somebody else makes ten
  changes a second (RT-01.9), measured by `apps/web/tests/performance/live-speed.spec.ts`
  against an optimized server. `live_batch_speed.rs` holds a batch to 20 ms on the server
  beside the time that the database takes to store it, which it tells apart, and
  `live_document_memory.rs` an open diagram to 10 times its JSON in memory
- `operations` are the operations of `apply`, except that a list position past
  the end is the end
- The TypeScript core answers `unsupported`, `core.wasm` knows no such request,
  and the static build has neither the adapter nor the requests in its first load.
  The build for a server runs `live-core.wasm` in place of `core.wasm` (D11), whose
  `hello` lists `live.start`, `live.receive`, `live.stop`, `live.expect_own`,
  `live.read_waiting` and `live.read_code_edits`
- The types are in `packages/core-protocol/src/live.ts`, with an example of each
  message in `packages/core-protocol/fixtures/live-messages.json` that a test there
  and one of the server hold to

### Discussions on the connection

Decision: D27. Criteria: RT-03. The core knows nothing of discussions: the
editor writes them over REST, and the main thread reads these messages
without passing them to the worker.

- `discussion` has `discussion_count`, `kind` (`thread_started`,
  `message_added`, `message_changed`, `message_deleted`, `status_changed`,
  `anchor_changed`, `thread_deleted`), `thread_id`, `user_id` and `user_name`
  (who did it) and the `thread` or `message` as the REST answer has it. It is
  sent after the transaction, to everybody connected, the sender too, and in the
  order of the counts. A request that is refused, fails, is sent again or changes
  nothing tells nothing
- `message_deleted` has `message_id`, and `message` is the message as the thread
  still has it, without its text, when it is a first one with answers, else null.
  Deleting the last message with a text is `thread_deleted`. `message_added` also
  opens a resolved thread again
- `joined` carries `discussion_count` as well, read once the connection receives,
  so an event with a count up to that one is no news. When a number is not the
  next one, the editor reads the summary, the list and the open thread again
- `discussion_count` with nothing but the number says that another server on the
  same database stored something: each server compares the count every 30 seconds
  while somebody is connected. The editor reads again
- Without a connection the editor reads the summary every 25 seconds while the
  page is visible, and the list and the open thread only when its count is another
  one, so a new message shows within 30 seconds (RT-03.8). It ends with `joined`
- `discussion_read` goes to every connection of the person whose mark moved, the
  tab that sent the request too, since a request does not name its connection
- `GET .../discussions` takes `status`, `cursor`, and `anchor_kind` (`table`,
  `group`, `note`) with `anchor_id` for the threads of one object, also one that
  the document lacks; one without the other is 422 `invalid_fields`. The list
  and a thread have `last_anchor_name` beside `anchor`, null until the object
  was deleted once; it counts only while the document lacks the object
- A canvas thread (D36) is started as a discussion is, with `pin`, `{ x, y }`, beside
  `anchor` (DS-11.3). Every answer and event with a thread has `pin`, null for a
  discussion, and `last_spot`, null until its object was deleted once: where the pin
  was on the canvas then, which counts only while the document lacks the object, as
  `last_anchor_name` does. No event tells of a new `last_spot`
- `PUT .../discussions/{thread_id}/anchor` moves, connects and frees a pin with
  `anchor` and `pin`, told as `anchor_changed`. A `pin` that is no place on the canvas
  or is on a note, a canvas thread without one and a discussion with one are 422
  `invalid_fields` (DS-13.3)
- `GET .../discussions` and Mark all as read are for the discussions, and with
  `kind`, `canvas_thread`, for the canvas threads (DS-12.6), in the query and in the
  body. `GET .../discussions/summary` has the numbers of the discussions in `anchors`
  and `unread_count`, every canvas thread in `canvas_threads` (`id`, `anchor`,
  `last_anchor_name`, `pin`, `last_spot`, `status`, `started_by`, `answer_count`,
  `is_unread`; the first started first) and their `unread_canvas_thread_count`
- `GET /api/diagrams/{diagram_id}/place` has `canvas_thread_count` beside
  `thread_count`, which counts the discussions alone
- A message has `mentions`, a list of `id`, `name` and `avatar_id` for the ids that
  stand in its text as `@{<id>}`; the id of a deleted account is `@{deleted}` in the text.
  A thread in the list has `first_message_mentions` for its
  `first_message_beginning`, which never ends inside a mention, so it can be a
  little shorter than 300 characters
- `GET .../discussions/people` answers whom the person may mention, a list of
  `id`, `name` and `avatar_id` by name (DS-09.2); it needs comment. A new or changed message
  that newly mentions anybody else is 422 `mention_not_allowed`, the person
  themself and a suspended account too, and never says whom or why
- A changed text can mention somebody who has read the message: the thread is
  unread for them again, so `message_changed` with their id in `mentions` may
  change their numbers
- Mark all as read is `PUT .../discussions/read` with the `discussion_count`
  of the list or the summary the person has seen: 204, and what was stored
  after that count stays unread. A count above the diagram's marks what is
  there, a lower one than before changes nothing, a negative one is a 422
  `invalid_fields`
- Nothing about discussions is a `batch`: it raises no `revision` and is not
  among the batches kept for 24 hours

## Planned requests (Phase 4 and Phase 4b)

Not built yet. The tables above name only what the core answers today, which a
test compares with `packages/core-protocol` (CR-01.1). The task that builds one
of these moves its row to the table it belongs to, Tools.

| Request | Payload | Result |
| --- | --- | --- |
| `naming.count` | | the naming styles of tables, columns and foreign keys with how many follow each, for the assistant's review (AI-04.1, Phase 4) |

`patch.review` and `patch.apply` with `digest` (D30, D32) are built, in Tools.
For a proposal `first_changes` are the listed changes when it was sent.
`gives_ids: true` is for a pasted answer (AI-10) and for the tools of an agent
in the browser; the server asks for the ids with the same request, for
proposals and for the assistant. How the app calls both is in
`11-ui-architecture.md`, Review of changes.

## Temporary TypeScript core

- Runs in a Web Worker too, so timing and async behavior match the real core
- Implements the whole protocol shape; capabilities start with editing,
  history, viewport, search, JSON open and save, and grow as the UI needs
- Built small and plain; it is replaced, not maintained long term
- From CR-04 (Phase 1b, decided 2026-12-12) it leaves the app build: the app
  runs only the WASM core, and the TypeScript core stays in the repository
  as a test reference, run only by the conformance suite and the fixture
  comparisons of CR-03 and CR-04.4. It gets no new features; a comparison
  covers only what it already has
- Lives in `apps/web/src/lib/core/ts-core/`, started by `startCoreWorker()`
  (`lib/core/core-worker.ts`); the UI imports only `#lib/core` (`CoreClient`,
  `startCoreWorker`), and a lint rule forbids the rest (CR-02.3)
- `CoreClient.request(type, payload)` is typed per request and returns a
  promise of its result or rejects with `CoreRequestError` (`code`,
  `details`); `on(event, listener)` delivers events. State classes wrap
  these in runes
- Operations and requests are registries (one handler each, grouped by
  area). Every operation changes the document through a change recorder
  that keeps each change as data, the value before and after: a failed batch
  rolls back with them, undo takes them back, and redo takes back what the undo
  did. Typed code changes the document through the same recorder. (The
  TypeScript core's redo replays the batch's operations.)

## Conformance tests

- One Vitest suite in `packages/core-protocol` drives a core only through
  messages: create, apply, undo, redo, viewport, import, export
- Each check names the capabilities it needs and is skipped when the core
  does not report them, so a core can start small; the TypeScript core must
  skip none (`apps/web/src/lib/core/core-worker.test.ts` runs the suite in
  a real Web Worker). Each check also lists the requests, operations and
  error codes it proves, so coverage of Phase 1 (CR-05.1) is computed, not
  claimed
- Every operation has a check that applies it, compares the result, undoes
  it (the document must match exactly, `meta` aside) and redoes it
- It runs against the TypeScript core now and the Rust WASM core later; the
  swap is allowed only when both pass the same suite
- Tests name acceptance criterion IDs where they prove one

## Settled questions (2026-11-29)

- TypeScript types from Rust: `ts-rs`, generated files committed and checked
  in CI
- Light index: sent in full when a diagram opens, then patched through
  `changed` events (about 40 bytes per object plus its name, so roughly
  400 KB more at 5,000 tables with names)
- Clipboard: our JSON plus DBML text
- Viewport: owned by the UI (browser storage or a per-user server setting),
  not part of the document; `viewport.set` only tells the core what is on
  screen
- From the UI architecture review (2026-11-29): the index carries names;
  `viewport.set` takes `detail` from the UI and returns stubs for
  off-screen relationship ends; `changed` carries `ids` of every touched
  object and `counts`; `render.get` serves image export without culling
