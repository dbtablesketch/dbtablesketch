# Part 7: Making a diagram, once

## Goal

An agent stores a diagram, and an answer that got lost makes no second one.

## Read first

1. This plan's README and part 6's Handoff.
2. MC-04.1, MC-04.2, MC-04.5, AP-06.2 to AP-06.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D31 in `docs/plans/04-decisions.md`, Sent twice.
4. The files the Code section names.

## Known facts

- `DiagramMakingService` (`crates/dbtablesketch-server/src/features/diagram_making/service.rs`) makes and stores for `/v1`, by a task that goes on when the client hangs up; the keys are in `crates/dbtablesketch-server/src/features/api/idempotency.rs`. `rmcp` drops the handler when the client is gone: the task must not go with it.
- A key of a header has 1 to 255 visible ASCII characters, and the server's own must be none of those: the kind of key belongs into the row, or in front of it a character that no header can hold. Look at the column and its unique index.
- Equal arguments: objects with their keys sorted, so another order of the same fields is the same call. A field that is `null` counts as left out (D8 of `api-creating`).
- A second call while the first still runs waits for it here, in place of 409 `still_creating`: a model would not try again. After AP-10.6's 30 seconds it is `busy`.
- The import's warnings quote the input: between marks, the first 20 and how many more.
- For part 9, or here when it is one line: with `mcp_anonymous` on, `refuse_other_revisions` reads the body of a stranger up to `max_diagram_bytes` before the tool refuses it, though no link needs more than some hundred kilobytes. A smaller bound for requests without a token keeps strangers from filling the server's memory.
- The tests of parts 5 and 6, the step `mcp-codes-met` and the job `acceptance` have their first whole run on `ecb7b3c5` (since 13:27). Do not push before the Rust jobs there have ended, or they never run to their end.
- A diagram that `create_diagram` makes belongs to the token's place, a team's too: test it with a token of a team, and that a person who has left the team since makes none there.
- Begin with the check runs of `ecb7b3c5`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/mcp/tools/create_diagram.rs`, `crates/dbtablesketch-server/src/features/mcp/equal_calls.rs` (new), `crates/dbtablesketch-server/src/features/api/idempotency.rs`, `crates/dbtablesketch-server/mcp/tools.json`, `crates/dbtablesketch-server/tests/mcp_creating.rs`, `crates/dbtablesketch-server/tests/mcp_equal_calls.rs` (new).

1. **The tool** with `ddl`, `dbml` or `patch`, `name` and `dialect`; the answer of MC-04.1.
2. **The refusals** of AP-06.5 and AP-10.5 to AP-10.7, each comparing the number of diagrams before and after.
3. **Equal calls**: again at once, after 23 and after 25 hours by the fake clock, two at the same moment on two connections of PostgreSQL, another token, another name, after the first diagram was deleted.
4. **The client hangs up**: the diagram is there, and the same call gives it.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/mcp_creating.rs` and `tests/mcp_equal_calls.rs` name MC-04.1, MC-04.2 and MC-04.5 for diagrams, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A `read` token gets `insufficient_scope` before anything is parsed.
- Tick this part in README Status and rewrite README Handoff.
