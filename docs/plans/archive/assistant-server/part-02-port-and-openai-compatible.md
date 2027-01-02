# Part 2: The provider port, and the first kind

## Goal

A question goes out and text, tool calls and an end come back as a stream.

## Read first

1. This plan's README and part 1's Handoff.
2. AI-11.2, AI-11.5 and AI-11.9 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, The provider port, and its sources: read those pages again.
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/infrastructure/github_releases.rs` is the HTTPS client with the system's roots and a base address for tests; its body is `Empty`, this one sends JSON.
- Chat Completions: tool calls come in pieces by `index`, `[DONE]` ends the stream, `max_completion_tokens` and `max_tokens` differ by server, `usage` comes only when asked for, and an error can come as an event after a 200. Read which local servers know which field before choosing.
- Local servers leave out what they do not know, or send a call whole in one piece, or without an id.
- Tests have servers of their own in `crates/dbtablesketch-server/tests/common/` (`fake_openid_provider.rs`, `fake_smtp_server.rs`).
- New from the owner (2026-12-30, D37 and AI-13, planned in pull request #1367, not on this branch yet): later each person can use a key of their own, in a task after `assistant-findings`. Build nothing of it now, but leave room: the port and everything that asks a provider take the provider (kind, address, model, key, bounds) as a value for this one question. Only the place that begins a question calls `working_settings`; no adapter, loop or tool reads the instance's settings or a global client with a key in it. Write this as a Decision (D9), it holds for parts 2 to 8.
- The migration: `api-creating` merges first and has a 0025 too, so this one becomes 0026 when develop is brought in (part 9).
- Begin with the check runs of `d0d7e250`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/provider.rs` (new: the trait, its request, its events, its failures), `crates/dbtablesketch-server/src/infrastructure/assistant_providers/` (new: `mod.rs`, `http_client.rs`, `event_stream.rs`, `openai_compatible.rs`), `crates/dbtablesketch-server/tests/common/fake_assistant_provider.rs`, `crates/dbtablesketch-server/tests/assistant_providers.rs` (new).

1. **The trait**: instructions, messages, tools and bounds in; `Text`, `ToolCall` (whole), `Usage` and `Ended` (finished, tools, cut off, declined) out.
2. **The client**: connect within 10 seconds, no redirect, certificates checked, only the headers of AI-11.2.
3. **The reader of event streams**: characters split between chunks, unknown events, comments, no end, a line that is too long.
4. **The adapter** and what it sends, compared with a golden request.
5. **The fake provider** with a script: answers, delays, a held second half, failures at each step.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/assistant_providers.rs` names AI-11.2 and AI-11.9 for this kind.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The size of the image before and after is in Handoff (budget 23,750,000 bytes).
- Tick this part in README Status and rewrite README Handoff.
