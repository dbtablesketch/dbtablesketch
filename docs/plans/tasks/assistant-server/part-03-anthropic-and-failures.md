# Part 3: The second kind, and every failure

## Goal

Whatever goes wrong at the provider has one code and one sentence.

## Read first

1. This plan's README and part 2's Handoff.
2. AI-11.3, AI-11.4 and AI-11.9 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, its sources on streaming, errors and stop reasons: read those pages again.
4. The files the Code section names.

## Known facts

- The Messages API: `system` beside the messages, `content_block_start`, `input_json_delta`, `message_delta` with the stop reason, `ping`, an `error` event after a 200, `cache_control` after the instructions and the contract, which are the same each time.
- Billing: 402, and 429 with a spend code, differ by provider; the codes are in their error pages.
- The provider's message can hold part of a key: it is dropped where the answer is read, not where it is shown.
- No test runs on this laptop (owner, again on 2026-12-30), and `cargo clippy` runs without `--all-targets`, once near the end of the part and never beside another check: CI lints the tests.
- Begin with the check runs of `7262dba1`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/infrastructure/assistant_providers/anthropic.rs` (new), `openai_compatible.rs`, `crates/dbtablesketch-server/src/features/assistant/provider.rs`, `crates/dbtablesketch-server/src/features/assistant/failure.rs` (new), `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/tests/assistant_providers.rs`, `crates/dbtablesketch-server/tests/assistant_failures.rs` (new), `crates/dbtablesketch-server/tests/common/fake_assistant_provider.rs`.

1. **The adapter** with a golden request.
2. **The shared tests** run over both kinds from one list.
3. **The table**: status, code and moment (before the stream, inside it) for both kinds, to the eight codes of AI-11.3.
4. **The last failure** with time, status and code, stored for the admin, without a text.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-11.3 and AI-11.9 have tests that name them; every code is met by both kinds or is said to be the other's only.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No error type holds the provider's text.
- Tick this part in README Status and rewrite README Handoff.
