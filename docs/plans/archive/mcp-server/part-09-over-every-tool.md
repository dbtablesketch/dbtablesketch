# Part 9: Rights, bounds and attacks over every tool

## Goal

A ninth tool without its cases fails.

## Read first

1. This plan's README and part 8's Handoff.
2. MC-03.7, MC-06.3, MC-07.4 to MC-07.6 and AP-01.5 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The Handoffs of parts 4 to 8 (`git log -p docs/plans/archive/mcp-server/README.md`).
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/tests/v1_rights.rs` and `v1_errors.rs` walk the table of `/v1` so: here the walk is over `tools.json`, with one example call for each tool in `tests/common/mcp_requests.rs`.
- One text for not found: an unknown id, the level none and another place are compared as text, without the mark's random value.
- The nested inputs of AP-10.7 are in `tests/deep_inputs.rs`; as an argument, `ddl` and `dbml` are a text of any depth, while a `patch` is cut at `serde_json`'s depth and is an error of the body.
- The queue of AP-10.6 is one for both doors: ten waiting imports of `/v1` make a tool wait.
- When the first proposal of an equal call was deleted by a person meanwhile, `send_once` answers `proposal_not_found`, and `finding_failure` in `propose_changes.rs` then says that `list_diagrams` has the diagrams, which does not help. Say what `create_diagram` says when its first diagram is gone: the same call made a proposal that is not there any more, and another title makes a new one. With a test.
- All eight tools have a function now, so the walk over `tools.json` has no exception: a tool without an example call fails.
- Begin with the check runs of `f6e0e329`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/tests/mcp_rights.rs`, `crates/dbtablesketch-server/tests/mcp_bounds.rs` (new), `crates/dbtablesketch-server/tests/mcp_marks.rs`, `crates/dbtablesketch-server/tests/deep_inputs.rs`, `crates/dbtablesketch-server/tests/common/mcp_requests.rs`, and what turns out wrong.

1. **Rights**: every tool with an id, for each level and place; a right that ended counts from the next call on.
2. **The attack fixture** over all eight, answers and refusals.
3. **The bound** of 48,000 characters over all eight with the large fixture and the longest names.
4. **The queue and the deep inputs**, with and without a token.
5. **An unexpected failure** in each: a failing database port, `-32603`, nothing of the cause.
6. **AP-01.5** as far as it waited for `/mcp`.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-03.7, MC-06.3, MC-07.4, MC-07.5, MC-07.6 and AP-01.5 have tests that name them and walk the file.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Taking one example call away fails each of these tests.
- Tick this part in README Status and rewrite README Handoff.
