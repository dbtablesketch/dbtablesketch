# Part 8: Proposing a change, and what became of it

## Goal

An agent suggests a change to a diagram and can ask later what was decided.

## Read first

1. This plan's README and part 7's Handoff.
2. MC-03.3, MC-03.6, MC-04.3 to MC-04.6 and AP-07 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. PR-01 and PR-07 in `docs/plans/acceptance/05-sharing-teams.md`.
4. D31 in `docs/plans/04-decisions.md`, The tools.
5. The files the Code section names.

## Known facts

- From `proposals-server` (its README's Handoff, For `mcp-server`, has the calls one by one): `find_open_to_proposals`, then `ProposalService::send` with `SentThrough::Mcp`; the patch is read with `read_patch`, not with `read_patch_field`, which is `/v1`'s alone.
- `send` takes the import place itself. A tool that takes one around it waits for itself when there is only one place.
- `send` gives the first proposal for a key that made one before, but does not say that it was there already, which MC-04.5 asks for: `send_once` knows it from `MadeOnce`, so its answer has to carry it.
- The service of proposals (`crates/dbtablesketch-server/src/features/proposals/service.rs`) sends one with `sent_through`; here it is `mcp`. Its Handoff in `archive/proposals-server/` says how it is called and what it answers.
- The answer says that nothing changes until a person applies it: an agent must not tell its person that it is done.
- A decline reason is a person's text: between marks. No name of a person is in an answer.
- The state `expired` is worked out from the time, and an open one says that a person has yet to decide.
- MC-03.3 is proven here: a patch written from the answer of `get_schema` with ids alone.
- No Rust test of parts 5, 6 and 7 has run to its end yet, so read first what `rust (ubuntu-latest)`, `rust tests (SQLite)`, `server tests (PostgreSQL ...)`, the step `mcp-codes-met` and `acceptance` say on the head commit, and fix what failed in a commit of its own, before the tools of this part. Hold your first push until those jobs have ended there.
- An equal call of `propose_diagram_changes` may be sent after the first proposal was applied, declined or expired: the answer says what became of it, as `get_proposal_status` does, and never that it waits for a person when it does not.
- `propose_diagram_changes` keeps the diagram's id in its arguments, so the key made of them tells two diagrams apart; a test sends one patch to two diagrams.
- Begin with the check runs of `820c944c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/mcp/tools/propose_changes.rs`, `crates/dbtablesketch-server/src/features/mcp/tools/proposal_status.rs` (new), `crates/dbtablesketch-server/src/features/mcp/equal_calls.rs`, `crates/dbtablesketch-server/mcp/tools.json`, `crates/dbtablesketch-server/tests/mcp_proposals.rs`, `crates/dbtablesketch-server/tests/mcp_tool_list.rs`, the test of PR-07.2.

1. **`propose_diagram_changes`**: id, counts, the review's address, the sentence; the refusals of PR-01.2 to PR-01.4 with `op_index`.
2. **The rights** of MC-04.4 for every level, a place that is not the token's, and an unknown id with the same text.
3. **`get_proposal_status`** in each state.
4. **Equal calls** for proposals, with MC-04.5's cases.
5. **The eight names**: the list in the test of part 4 is empty now; no tool applies, declines, reopens or deletes, and PR-07.2's test reads the file too.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/mcp_proposals.rs` names MC-03.3, MC-03.6 and MC-04.3 to MC-04.6, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A proposal through `/mcp` and one through `/v1` differ in `sent_through` alone.
- Tick this part in README Status and rewrite README Handoff.
