# Part 1: A core that is live

## Goal

The app can start a core that takes part in live editing, on a server only.

## Read first

1. This plan's README.
2. Live editing (Phase 3) in `docs/plans/09-core-interface.md`, the first table and its notes.
3. The Handoff of `docs/plans/archive/live-server/README.md`, For `live-editor`, and that of `live-code` (in `docs/plans/archive/live-code/` or `docs/plans/tasks/live-code/`), For `live-editor`.
4. The files the Code section names.

## Known facts

- `scripts/build-wasm.ts` builds each module from `crates/dbtablesketch-wasm` with its features; `performance-budgets.json` has a budget for each and `scripts/bundle-size.ts` reads them.
- `REQUEST_TYPES` of the core is compared with the TypeScript protocol (`packages/core-protocol`), and the live requests are answered beside it (D12 of `live-server`).
- `wasm-core-worker.ts` imports the glue of `core`; `start-core-worker.ts` compiles the module once for the page; `core-worker-script.ts` keeps the workers' scripts in memory.
- `app-mode.ts` tells the builds apart at build time.
- With `live` on, numbers are read with `float_roundtrip`: every result of `core-equal-results.test.ts` has to stay the same.

## Code

Files: `scripts/build-wasm.ts`, `crates/dbtablesketch-wasm/`, `packages/core-protocol/`, `apps/web/src/lib/core/` (`start-core-worker.ts`, `wasm-core-worker.ts`, `core-module-loading.ts`), `performance-budgets.json`, `scripts/bundle-size.ts`, their tests, `.github/workflows/ci.yml` where modules are named.

1. **Measure** `core` with and without `live`, gzip at level 9, and decide by D2.
2. **The module** in the server build alone; the static build's file list has no trace of it (a test).
3. **The types** of `live.start`, `live.receive`, `live.stop`, `live.send` and `live.waiting`, and of the messages on the socket, by hand as the others are and compared with the core's as they are.
4. **The conformance tests** run on the live module too, so that a server's editor does what a static one does.
5. **The budgets**: a new one for the module, measured plus about 10%, with its reason in the `$comment`.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A Vitest test starts the live core from its module, sends `live.start`, applies an operation and gets `live.send`; the static build is unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The sizes before and after stand in Handoff.
- Tick this part in README Status and rewrite README Handoff.
