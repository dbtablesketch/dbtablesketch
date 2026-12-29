# Part 2: The schema as JSON

## Goal

A program reads tables, columns and relationships by their names, and finds each object's id.

## Read first

1. This plan's README and part 1's Handoff.
2. AP-04 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, Reading.
4. The document's fields in `docs/plans/06-data-model.md` (`grep -n '^#'`).
5. The files the Code section names.

## Known facts

- `find_in_place` in `crates/dbtablesketch-server/src/features/diagrams/service.rs` judges the place and the level in one query, and answers a list entry, not the document. `find` answers the document of a live diagram as it is now (AP-03.3). The route needs both, and no second query that could judge otherwise.
- Two tables may have one name in two schemas, and a relationship has columns on both ends, in pairs. Names refer; the id decides where names are equal.
- The online shop has a document for each dialect in `packages/core-protocol/fixtures/export/`; `every-field.json` uses every field of the format.
- Reading a large document and writing this answer is work for a blocking thread when it takes long: look at how `/api` reads the document for its own answer.
- `SchemaLevel::from_name` and `simple_diagram` are public in `dbtablesketch_core::export`: `?level=simple` is the same body made from `simple_diagram`, and D6 says what else it leaves out (the description, whether a column is nullable). A field that `simple` leaves out is not in the answer at all, rather than null or empty, and `openapi/v1.json` says for each such field that it is only there with `detailed`.
- Handoff wants the image's size with the exporters from the `docker image` job of `2c8dc21a`, or of the next commit whose job ended.
- The order of what is listed is a promise too: take the document's order for columns, and say in the description what order tables and relationships have.
- Begin with the check runs of `2c8dc21a`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api/schema_body.rs` (new), `crates/dbtablesketch-server/src/features/api/handlers.rs`, `routes.rs`, `route_rules.rs`, `crates/dbtablesketch-server/src/features/diagrams/service.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_schema.rs` (new), `crates/dbtablesketch-server/tests/fixtures/v1-schema/` (new golden files).

1. **The body** of AP-04.1 in types of its own, each object with its `id`, every reference by name.
2. **`?level=`** `simple` and `detailed`; another value 422 `invalid_fields`.
3. **Golden files** for each dialect at both levels, and one for `every-field.json`.
4. **AP-04.2**: the same document with moved tables, other colors and sizes and new records gives the same `data` apart from `revision`.
5. **The description** of the route, with an example of two small tables.

## Steps

1. `git pull` on `feat/api-reading`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/v1_schema.rs` names AP-04.1, AP-04.2 and AP-04.4 and passes on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No position, size, color or sample row is in a golden file (searched by key).
- Tick this part in README Status and rewrite README Handoff.
