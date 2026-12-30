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
- Part 1's commit had no failed check. Part 2's tests, the Rust ones among them, run for the first time on this part's starting commit. Look at `assistant-consent-*.png` once more in both themes and on the phone: the list is longer now.
- D9 stands (adviser): the session answer cannot fail because of the assistant, since a key that does not decrypt counts as off, and that is tested.
- `docs/plans/archive/assistant-server/` is on develop since #1401 (08:15), with `docs/plans/13-assistant-answers.md` for the events. `proposals-server` (#1381) is about to merge, and `mcp-server` runs beside this task then: `features/api/` and `features/mcp/` stay theirs.
- Merge develop in before the first push of this part.
- An answer that was given up on this side (Stop, a closed tab) must not come back: what the reader still gets after Stop is dropped, and a new question can go out at once, though the server may say `assistant_answering` for a moment. Decide what the person sees then, and test it.
- Begin with the check runs of `2be64827`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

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
