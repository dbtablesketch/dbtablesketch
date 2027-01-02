# Part 1: The contract

## Goal

One file says what a patch may hold, and it is short enough to hand to a model.

## Read first

1. This plan's README.
2. AL-03 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D30 in `docs/plans/04-decisions.md`, One patch format and What it can hold.
4. PR-01.3 in `docs/plans/acceptance/05-sharing-teams.md` (the ids' rule).
5. Editing in `docs/plans/09-core-interface.md`.
6. The files the Code section names.

## Known facts

- The operations are `OperationPayload` and its types in `crates/dbtablesketch-core/src/operations/operation_types.rs`; `operationTypes` in `packages/core-protocol/src/operations.ts` lists all 50. How the files in `packages/core-protocol/src/generated/` are made and checked in CI: look for `ts_rs` there and in `ci.yml`.
- Links take a patch already (PG-04.3): `apps/web/src/lib/features/diagram-links/link-changes.ts`, `packages/core-protocol/fixtures/link-patch/`.
- `ajv` 8 with draft 2020-12 is used by `packages/file-format/`.
- Whether the core refuses an unknown field in an operation decides whether the schema may say `additionalProperties: false`: AL-03.3 wants both to agree. Look before you write it.

## Code

Files: `crates/dbtablesketch-core/Cargo.toml`, `crates/dbtablesketch-core/src/operations/` and the model types it uses, a maker of the file (a test or an example as `ts-rs` has it), `packages/core-protocol/schema-patch-contract.json` (made), `packages/core-protocol/src/schema-patch-contract.test.ts` (new), `.github/workflows/ci.yml` only when a step is missing.

1. **Measure first**: the bare schema of all operations, in characters, into Handoff (budget: 48,000).
2. **Two patches**: the root for a new diagram, `$defs/proposal` for an existing one, each with its list of operations and `version` (1, optional).
3. **Refused ones** by name in one list that the test of part 2 reads.
4. **Descriptions**: each operation and field, from the doc comments; the ids' rule at the root.
5. **Up to date in CI**: making it again changes nothing.
6. **Valid by itself**: draft 2020-12 without the network.

## Steps

1. `git pull` on `feat/patch-contract-and-prompts`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The file is committed, CI compares it with a new one, and a test names AL-03.1 and AL-03.2.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `core.wasm` has not grown by a byte, and neither has the server binary.
- Tick this part in README Status and rewrite README Handoff.
