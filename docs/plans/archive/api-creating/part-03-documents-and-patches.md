# Part 3: Documents and patches make one too

## Goal

What was read from `/schema-full` can be sent back, and a patch makes a diagram as a link does.

## Read first

1. This plan's README and part 2's Handoff.
2. AP-05.2 and AP-06 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), AL-03 there too.
3. SV-06.7 in `docs/plans/acceptance/07-platform.md`, PG-04.3 in `02-diagrams-and-storage.md`.
4. The files the Code section names.

## Known facts

- The new id of a `document` replaces the old one before anything is looked up; what else in a document names the diagram's id: look at the format.
- `read_diagram_document` (`crates/dbtablesketch-server/src/features/diagrams/`) answers SV-06.7's codes; the bytes of an older version are upgraded by the core.
- What the app checks of a patch before the core sees it (`version`, size, depth, shape) is in `apps/web/src/lib/features/diagram-links/link-changes.ts`, with fixtures in `packages/core-protocol/fixtures/link-patch` and `schema-patch`. The server needs the same checks in Rust, for proposals too: write them where both find them, and run the same fixtures.
- A patch may name the diagram itself (`diagram.update`): AP-06.3 says that `name` wins.
- Hold your first push until `rust (ubuntu-latest)`, `server tests (PostgreSQL 15)`, `docker image` and `server e2e` have ended on part 2's commit: `v1_creating.rs` and `v1_bodies.rs` have never run. Write the image's size with the import into Handoff.
- A zero byte: part 2 refuses it in `name`, but a `document` can have one in its name or description, and a DBML text in its project's note. Those go into text columns, which PostgreSQL refuses, so the answer would be a 500. Try each on both databases, and refuse them as `invalid_schema` or `invalid_document`.
- `chore/platforms-at-the-end` (#1350) takes the Windows tests out of pull requests (owner, 2026-12-29: the server comes with Docker alone until 1.0.0). When it is on develop at your first push, merge develop in with that push. A deep input is then tested on Linux only until the stable release; keep the thread and its stack as they are.
- The patch checks you write in Rust are used by `proposals-server` next: keep them free of `/v1`'s types.
- Begin with the check runs of `d43a52d8`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/diagram_making/patch_input.rs` (new), `made_diagram.rs`, `crates/dbtablesketch-server/src/features/api/creating.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_creating_documents.rs`, `crates/dbtablesketch-server/tests/v1_creating_patches.rs` (new).

1. **`document`**: a new id, its own dialect, 422 `invalid_fields` when `dialect` is sent with it.
2. **AP-05.2** with `every-field.dbts.json`: read by `/schema-full`, sent, read again, equal apart from id and times.
3. **`patch`** with `dialect` required, `op_index` in the refusal, versions as AL-03.4 has them.
4. **The fixtures** of links and of the contract through this route: each gives the schema the link gives.

## Steps

1. `git pull` on `feat/api-creating`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-05.2, AP-06.1 to AP-06.5 and AL-03.4 have Rust tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A document with the id of somebody else's diagram gives the same answer as one with an id nobody has.
- Tick this part in README Status and rewrite README Handoff.
