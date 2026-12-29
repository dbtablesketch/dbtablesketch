# Part 4: Types, the patch format, and tags

## Goal

A program learns what it may write, and asks again without loading again.

## Read first

1. This plan's README and part 3's Handoff.
2. AP-08, AP-10.1 and AP-10.2 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), AL-03.1 there too.
3. Type catalog in `docs/plans/06-data-model.md`.
4. The files the Code section names.

## Known facts

- `type_catalog` in the core gives what `catalog.get` answers (`crates/dbtablesketch-core/src/tools/catalog_get.rs`); whether it is public: look. The editor's list is made from the same.
- The contract is `packages/core-protocol/schema-patch-contract.json`, kept up to date by `scripts/ci/schema-patch-contract.ts`: `include_str!` takes its bytes into the binary, about what it weighs for the image.
- `crates/dbtablesketch-server/src/features/entity_tag.rs` answers 304 for `/api` with a tag made from a revision alone; its comparison of `If-None-Match` is what `/v1` needs as well.
- The answer of one diagram shows its visibility, level, name and addresses, which change without a save. `DBTABLESKETCH_PUBLIC_URL` changes with a restart only, but an answer held from before has the old one.
- The two routes of T4 need a token (row T4) and no diagram.
- Decided for step 2 (the adviser): the contract is answered as its bytes, `application/json`, without an envelope, and so is what AP-09.1 calls the exceptions: add "the patch format (AP-08.3)" to that criterion's sentence in the same commit, and to the description's words on the envelope.
- The tag is weak, as `/api`'s are (`revision_entity_tag`), since the bytes also depend on compression, and it is made before the document is read: a program that asks every minute costs one small query. The list (T1) has no tag, AP-10.1 names T2, T4 and T6 only.
- `Cache-Control` of an answer behind a token is `private, no-cache`: look at what `/api` sends, and take the stricter one.
- If #1323 is merged when this part starts, merge develop in first (Handoff says how to solve the conflict in `markdown_ai_exporter.rs`), add the test about ids at the short level, and say so in Handoff; if not, part 5 does it.
- Begin with the check runs of `594e14d7`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api/reference.rs` (new: types and contract), `crates/dbtablesketch-server/src/features/api/entity_tags.rs` (new), `crates/dbtablesketch-server/src/features/entity_tag.rs`, `crates/dbtablesketch-server/src/features/api/route_rules.rs`, `routes.rs`, `handlers.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_reference.rs`, `crates/dbtablesketch-server/tests/v1_entity_tags.rs` (new).

1. **`GET /v1/data-types?dialect=`** with the refusals of AP-08.2.
2. **`GET /v1/schema-patch-contract`**, the file's bytes, no envelope of ours around them if AP-08.3 and AP-09.1 agree: when they do not, the criterion that says "the bytes" wins, and AP-09.1's list of exceptions gets the route in the same commit.
3. **Tags** on every 200 of rows T2 and T4, 304 without a body, `Cache-Control` as `/api` has it.
4. **Tests**: a save changes the tag of all three routes of a diagram; visibility and level that of AP-03; forms, levels and versions never share one; rights come before the tag.

## Steps

1. `git pull` on `feat/api-reading`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-08.1 to AP-08.3, AP-10.1 for the routes there are, and AP-10.2 have Rust tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A 304 is answered only after the same checks of token, place and level as a 200.
- Tick this part in README Status and rewrite README Handoff.
