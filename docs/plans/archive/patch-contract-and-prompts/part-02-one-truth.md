# Part 2: One truth, one version

## Goal

Whoever follows the contract is never refused by the core, and the other way round.

## Read first

1. This plan's README and part 1's Handoff.
2. AL-03 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. PG-04 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/tests/link_patch_fixtures.rs` runs the link fixtures in Rust, and the conformance suite in `packages/core-protocol/conformance/` runs a core behind its messages.
- `readLinkChanges` in `apps/web/src/lib/features/diagram-links/link-changes.ts` reads a link's patch; its sentences are in `apps/web/src/lib/i18n/diagram-link-messages.ts`.
- The website is a static export; `website/app/llms.txt/route.ts` shows how a file of its own is written at build time. `scripts/build-pages-site.ts` joins website and app.
- There is no stable release yet. `scripts/ci/` has checks that read releases (`grep -rn releases scripts/ci`); a check that needs the network must not fail a pull request when GitHub does not answer.
- D6 holds for `patch.apply` alone. The types it reads (position, move, bend, route, a record's cell) are also those of files, of `apply`, of undo and of live batches: those go on ignoring what they ignore today, or a newer file and an editor of another version would be refused. Show it with a test: a file and a live batch with such a field are read as before.
- A `schema.add` and an `enum.add` with fields left out are taken by the core today, and links with them may exist: let the contract allow leaving them out, and keep the core as it is. When the types for that change the generated protocol types, look that nothing else has to change.
- A proposal's `table.add` with `records` stays open for `proposals-server`: do not decide it here.
- 1,079 characters are left of the 48,000: write the new length into Handoff.
- Begin with the check runs of `572ab93b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `packages/core-protocol/fixtures/schema-patch/` (new, `valid/` and `invalid/`), `packages/core-protocol/src/schema-patch-contract.test.ts`, `crates/dbtablesketch-core/tests/schema_patch_fixtures.rs` (new), `apps/web/src/lib/features/diagram-links/link-changes.ts` with its test, `website/app/schema-patch-contract.json/route.ts` (new) with its test, `scripts/ci/stable-patch-fixtures.ts` (new, with a test), `ci.yml`.

1. **At least one valid fixture for each operation**, each on a document that it fits; the invalid ones: an unknown operation, an unknown field, a wrong type, a refused operation.
2. **The walk** over `operationTypes`: each is described or named as refused.
3. **`version`** in a link, before anything else of the patch is read, with AL-03.4's sentence.
4. **The website's file**, the same bytes.
5. **The check for later releases** (AL-03.5), which says today that there is nothing to compare with.

## Steps

1. `git pull` on `feat/patch-contract-and-prompts`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AL-03.3 to AL-03.5 and the website's half of AL-03.1 have tests that name them, on both sides.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A link without a version opens as before.
- Tick this part in README Status and rewrite README Handoff.
