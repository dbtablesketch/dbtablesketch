# Part 6: The whole way, and ready

## Goal

Somebody with a token and `curl` can do it from the description alone.

## Read first

1. This plan's README and part 5's Handoff.
2. Every criterion of Base in its file.
3. The Handoffs of parts 1 to 5 (`git log -p docs/plans/archive/api-creating/README.md`).
4. The files the Code section names.

## Known facts

- `scopeHints` in `apps/web/src/lib/i18n/api-token-messages.ts` says that Read and write does the same as Read for now: it makes diagrams now, and still changes none.
- `apps/web/tests/server/api-tokens-whole.spec.ts` is the pattern of a whole way with a token.
- Every listed error code has to be met by a test (AP-11.3), `insufficient_scope` among them now.
- Parts 3 to 5 have tests that never ran to their end in CI: this part reads all of their jobs before `gh pr ready`, on Linux, Windows and both databases.
- Pull requests #1354, #1356, #1367 and #1370 merge soon and add lines at the end of `docs/plans/PROGRESS.md` and to `CHANGELOG.md`: bring develop in once, right before the push you mean to be the last, and keep both sides.
- `cargo clippy` without `--all-targets`, once near the end, never beside another check; no test runs on the laptop.
- Begin with the check runs of `7834533f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/tests/server/api-creating-whole.spec.ts` (new), `apps/web/src/lib/i18n/api-token-messages.ts`, `CHANGELOG.md`, `docs/plans/09-core-interface.md`, `docs/plans/06-data-model.md`, `docs/plans/10-architecture.md`.

1. **The whole way** on the server build: a token made on the page, SQL sent, the diagram opened in the editor with its tables beside each other, sent again with the same key, and in the list once.
2. **The words** on the tokens page.
3. **The examples** in `openapi/v1.json`, each sent as it stands by a test.
4. **The changelog**: what can be sent, what comes back, and the key.
5. **The docs** as it was built. Handoff has, criterion by criterion, which test proves it and what waits for `proposals-server`, and for that task and `mcp-server` how to run a patch and use the places and the keys.

## Steps

1. `git pull` on `feat/api-creating`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it, or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The sizes of the Docker image and the binary are in Handoff.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
