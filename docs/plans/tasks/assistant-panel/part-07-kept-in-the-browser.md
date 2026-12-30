# Part 7: The chat is kept, and forgotten

## Goal

A chat survives a reload, belongs to one account, and is gone when it should be.

## Read first

1. This plan's README and part 6's Handoff.
2. AI-09 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, The chat.
4. The files the Code section names.

## Known facts

- The browser's database is `apps/web/src/lib/storage/browser-database.ts`: a new store raises its version, with a test that opens an older one.
- A suggestion can have 10 MB, a chat 200 messages: say what is dropped first when it gets too much, and never half a message.
- Signing out happens in this tab, in another tab, or by a session that ended: only the first is a sign out that deletes; look at what else is deleted there today.
- An answer that runs while the tab is reloaded is a stopped one afterwards.
- Two tabs with the same diagram write the same chat: the newest whole chat wins, and neither tab breaks.

## Code

Files: `apps/web/src/lib/storage/assistant-chats.ts` and its test (new), `apps/web/src/lib/storage/browser-database.ts`, `apps/web/src/lib/features/assistant/chat-window.ts` and its test (new), `apps/web/src/lib/features/assistant/assistant-chat-state.svelte.ts`, `apps/web/tests/server/assistant-history.spec.ts` (new).

1. **Kept** with suggestions, findings and what was applied; another account sees nothing.
2. **`/new` and New chat**, signing out, a deleted diagram.
3. **What is sent**: the newest whole messages up to 60,000 characters, the mark where they begin, 200 messages kept.
4. **Storage that is full or not allowed**: the chat goes on and says that it will not be kept.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-09.1, AI-09.3 and AI-09.5 have server tests that name them, AI-09.4 Vitest.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No text of a chat is in `localStorage`, in an address or in a log.
- Tick this part in README Status and rewrite README Handoff.
