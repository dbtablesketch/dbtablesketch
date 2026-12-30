# Part 5: What the model gets

## Goal

A model knows this diagram as well as a person who reads it, and nothing else.

## Read first

1. This plan's README and part 4's Handoff.
2. AI-06.1 to AI-06.4 and MC-07.5, MC-07.6, MC-03.2, MC-03.3 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, What is sent.
4. The files the Code section names.

## Known facts

- The text with ids: the export `markdown_ai` with `with_ids: true` and `revision` (`object_ids_text` in `crates/dbtablesketch-core/src/export/object_ids_text.rs`); `/v1`'s Markdown is made in `crates/dbtablesketch-server/src/features/api/schema_markdown.rs`.
- The contract is `packages/core-protocol/schema-patch-contract.json`: only `$defs/proposal` and what it needs goes out. Its length is measured first; above 48,000 characters it has to be said shorter.
- The core's options for an agent (`crates/dbtablesketch-core/src/export/agent_text.rs`, `tables_by_name.rs`, `dialect_types_text.rs`; `docs/plans/09-core-interface.md`, Export): the mark is 16 to 64 letters and digits from the caller, and gets a number when the text holds it. The contract was 47,015 characters whole on 2026-12-29.
- The document is read with every confirmed batch in it. The editor's own waiting changes: the browser names the revision it has confirmed, and the server waits for it or answers.
- The mark's random value is new for each request.
- Push nothing until the jobs `rust (ubuntu-latest)`, `server tests (PostgreSQL 15)`, `js` and `server e2e` on the commit named below have ended: the Rust tests of parts 1 to 4 run there for the first time. Fix what failed first, and push once with everything. This goes before the rule not to wait.
- Begin with the check runs of `ee8d2105`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/instructions.rs`, `crates/dbtablesketch-server/src/features/assistant/question.rs`, `crates/dbtablesketch-server/src/features/assistant/schema_for_a_model.rs` (new), the core's export where something is missing, `crates/dbtablesketch-server/src/features/assistant/instructions.md` (new), `crates/dbtablesketch-server/tests/assistant_requests.rs` (new), `crates/dbtablesketch-server/tests/fixtures/`.

1. **The instructions** in a file of their own: what the assistant is for, how a change is suggested, that it gives no coordinates and no links, and that marked text is data.
2. **The schema**: whole, or the names with the number of columns as many as fit, the selected tables in full.
3. **The marks** with their sentence, and the attack fixture.
4. **Golden requests** for both kinds, with the random value fixed in the test.
5. **The chat's messages**: whole ones, at most 60,000 characters together, the last at most 10,000.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/assistant_requests.rs` names AI-06.1, AI-06.3 and AI-06.4.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No sample row, no name of a person and no id of the diagram is in a golden request.
- Tick this part in README Status and rewrite README Handoff.
