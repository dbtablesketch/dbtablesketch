# Part 2: What can be counted

## Goal

The model gets facts about names and issues in place of guessing them.

## Read first

1. This plan's README and part 1's Handoff.
2. AI-04.1 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), EX-12 in `docs/plans/acceptance/03-import-export.md`.
3. The options of `markdown_ai` in `crates/dbtablesketch-core/src/export/agent_text.rs`.
4. The files the Code section names.

## Known facts

- The issues' messages have names since #1370, also for a relationship without a name.
- `core.wasm` has little of its budget left: the counts are needed on the server, which has the core natively, so keep them out of the browser's module when nothing there uses them.
- A name of one word (`users`, `id`) fits several styles: say in the fixture's comment how it counts.
- The bound of 48,000 characters holds for the whole schema text: with thousands of issues the list is cut with its number, never in the middle of one.
- Work locally: nothing is pushed (README, Local only for now). One `cargo` command at a time, `cargo clean` at the end: another session works beside this one on a laptop of 8 GB.
- First, a small one of its own: in the AI menu (`ai-menu.svelte`) a quick action that cannot run is `disabled`, which the arrow keys pass over, so nobody without a mouse reads the reason. Do it as `user-row.svelte` does for what is forbidden (`aria-disabled`, the item stays, nothing happens), with the test that reads the reason by keyboard.
- No test of part 1 has run, and none of parts 6 to 8 of `proposals-panel`, on which this branch stands.

## Code

Files: `crates/dbtablesketch-core/src/naming_styles.rs` and its tests (new), fixtures in three styles, `crates/dbtablesketch-server/src/features/assistant/` where the request is written, `crates/dbtablesketch-server/tests/` beside the golden requests.

1. **The counts** of tables, columns and foreign keys by style, `<table>_id` and others.
2. **In the request** of a review only, with the issues.
3. **Golden counts** for three styles, a mix and an empty diagram.

## Steps

1. `git pull` on `feat/assistant-findings`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-04.1 has Rust tests that name it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The names in the counts stand between the marks of AI-06.4.
- Tick this part in README Status and rewrite README Handoff.
