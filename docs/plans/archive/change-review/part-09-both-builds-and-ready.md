# Part 9: Both builds, and ready

## Goal

Copy, ask, paste, look, apply, undo: once in each build, and with somebody else in the diagram.

## Read first

1. This plan's README and part 8's Handoff.
2. Every criterion of Base in its file.
3. The Handoffs of parts 1 to 8 (`git log -p docs/plans/archive/change-review/README.md`).
4. The files the Code section names.

## Known facts

- The server build has levels: view and comment may copy (AI-10.6). A guest and a shared view: look at what the matrix D24 gives them (row A1).
- PR-03.7 (2,000 tables, 200 changed, no task over 50 ms) is `proposals-panel`'s. Measure it once here in the `performance` job's way and write the numbers down, so that task knows what it starts with; do not make it a check.
- `compareSides` reads two whole documents on the main thread, which is the first place to look when that number is large.
- `data` of the primary key: the prompts page (AL-01, `lib/features/tools/`) and the website's `/agents.md` do not say that a primary key of several columns is an index of the kind `primary`; two columns with `primary_key: true` are the error `multiple_primary_keys`. Mend both texts in this part, in a commit of its own, with an example that a test runs, and take the "To do, small" point out of `docs/plans/PROGRESS.md` in the same commit (the one edit of that file this part makes).
- Nobody measured the size budgets since part 6: read them in the `js` job of `d73c276d` first. `core.wasm` has 488,000, all JavaScript what `performance-budgets.json` says after develop is merged in.
- #1310 (`api-tokens`) merges before this task: merge develop in before the last push, keep both sides of `CHANGELOG.md`, `performance-budgets.json` and the budgets' text, and read the sizes again after it.
- `window.reviewChanges` (D22) stays while the tests use it. `webmcp` starts right after this task from `changeReview.show`, `onShown` and `isOpen`: say in Handoff what a caller has to know.
- DC-01.4 failed once in `server e2e` on `ff098cbf` (73 and 52 ms, 50 allowed). When it fails again, look for a cause here before a second run; no speed limit is widened.
- Begin with the check runs of `d73c276d`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/tests/server/take-to-ai.spec.ts` (new), `apps/web/tests/e2e/take-to-ai-whole.spec.ts` (new), `CHANGELOG.md`, `docs/plans/09-core-interface.md`, `docs/plans/11-ui-architecture.md`, `performance-budgets.json` where a budget was raised.

1. **The whole way** in the static build and `/draw`, and on a server, where the other person sees the applied changes and one's own undo takes them back.
2. **Levels** on the server: copying with view and comment, without the answer's part.
3. **The changelog**: what Take to your AI does, where it is, and that nothing leaves the browser.
4. **The docs** as it was built: `patch.review` moves to Tools, `patch.apply` has its `digest`, and the way in for `webmcp`, `proposals-panel` and `assistant-panel` is written down with an example.
5. **Handoff**: criterion by criterion which test proves it, the sizes of every module and of all JavaScript, and the numbers for PR-03.7.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it, on both builds where it says so.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The function that gives ids and the text with ids are named in Handoff for `proposals-server`, `mcp-server` and `assistant-server`.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
