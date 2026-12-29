# Part 2: SQL and DBML make a diagram

## Goal

A script sends its dump and gets the address of a diagram.

## Read first

1. This plan's README and part 1's Handoff.
2. AP-06.1 to AP-06.5, AP-09.3 and AP-01.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, Creating.
4. DM-06.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`, TM-05.4 in `05-sharing-teams.md`.
5. The files the Code section names.

## Known facts

- `DiagramService::create` (`crates/dbtablesketch-server/src/features/diagrams/service.rs`) stores a document for a person and a team, with the default grants and the maker's; its audit event is the one `POST /api/diagrams` writes (its row in the table of rights has the kinds).
- `JsonBody` (`crates/dbtablesketch-server/src/features/api/json_body.rs`) reads a body and names unknown fields; no route has used it yet. A JSON text of 10 MB of SQL is larger than 10 MB: the body's limit is `DBTABLESKETCH_MAX_DIAGRAM_BYTES`, the text's own limit is part 4's.
- The editor's rule for a diagram's name: look at how the app and the core check it (`diagram.update`), and take the core's.
- The time of a stored diagram is the server's clock, also inside the document.
- Hold your first push until `rust (windows-latest)`, `rust (ubuntu-latest)` and `docker image` have ended on part 1's commit: `deep_inputs.rs` has never run, and a push cancels it. Write into Handoff how long it takes on Windows and what the image weighs with the `import` feature. When a deep input overflows there, that is the first thing to cure.
- `make_diagram` (`features/diagram_making/`) is the one way in. Its `RefusedInput.message` is the core's and can quote the input: the answer has words of its own for each `RefusalReason`, with `line` and `column`. `warnings` and `skipped` quote names and statements on purpose (AP-06.5), so they belong in the answer and in no log line.
- The name is checked before `make_diagram`; for a patch a name the core refuses would be a 500.
- An import has no bound on how many run at once until part 4: that is known, and nothing is released before.
- Begin with the check runs of `a73e05f8`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api/creating.rs` (new), `route_rules.rs`, `routes.rs`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_creating.rs`, `crates/dbtablesketch-server/tests/v1_bodies.rs` (new).

1. **The route** with row T3 and the scope `read_write`; a `read` token gets 403 `insufficient_scope` with the scope in `WWW-Authenticate`.
2. **One input of four**: none or two is 422 `invalid_fields`, `document` and `patch` until part 3 as well, and nothing says that they are coming.
3. **201** with AP-03.1's fields, `warnings`, `skipped` and `Location`.
4. **`name` and `dialect`** by AP-06.3, `invalid_schema` with line and column by AP-06.5.
5. **Bodies** (AP-09.3): not JSON, another content type, an unknown field; a marker text in each is in no answer and no log.
6. **Team and Personal**: grants, visibility, the audit event, and that the diagram opens at `/api` with its tables.

## Steps

1. `git pull` on `feat/api-creating`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/v1_creating.rs` and `tests/v1_bodies.rs` name their criteria and pass on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A refusal stores nothing: the number of diagrams is compared in every such test.
- Tick this part in README Status and rewrite README Handoff.
