# Part 3: The stream and the chat's state

## Goal

A question goes out, and what comes back in pieces is one message that is right at every moment.

## Read first

1. This plan's README and part 2's Handoff.
2. AI-03.3 to AI-03.6, AI-07.5, AI-11.3 to AI-11.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The file that describes the events, named in `assistant-server`'s Handoff.
4. The files the Code section names.

## Known facts

- The clients of the server are in `apps/web/src/lib/server-api/`, each checks the form of an answer. This one reads a `POST` with `fetch` as a stream of events: characters split between two chunks, comments as signs of life, an end without the last event.
- What a question carries: messages, the parts so far for Continue, the selected tables, the host the person agreed to.
- The editor's own waiting changes are stored before a question goes out (`whenEditsSettle`), since the server reads the stored document (AI-06.1).
- Refusals before the stream begins are JSON (`provider_changed`, `assistant_answering`, `busy`, `assistant_limit_reached`, 403, 404); after it began a failure is an event.

## Code

Files: `apps/web/src/lib/server-api/assistant-client.ts`, `apps/web/src/lib/server-api/event-stream.ts`, `apps/web/src/lib/features/assistant/assistant-chat-state.svelte.ts` and their tests (new).

1. **The reader** of the stream, with the cut fixtures of the server's tests.
2. **The state**: one answer at a time, its text, parts, counts, reason of the end; Stop aborts the request.
3. **A failure** puts the message back into the field with Try again and keeps the complete parts.
4. **Every code** of AI-11.3 and every refusal has a sentence and who can do something.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Vitest names AI-03.4, AI-03.5, AI-07.5 and AI-11.4 for each case.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Nothing is sent again by the browser by itself.
- Tick this part in README Status and rewrite README Handoff.
