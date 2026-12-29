# Part 5: Mentions in the field

## Goal

Mentioning somebody takes one character and a name.

## Read first

1. This plan's README and part 4's Handoff.
2. DS-09.1 and DS-10 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The field is a `textarea` in `apps/web/src/lib/features/discussions/message-field.svelte`; messages become elements in `apps/web/src/lib/features/discussions/message-text/` from the nodes of the parser, never from HTML.
- A name can hold any character, also `@`, `*` and `[`, and two people can have one name: what was chosen is known by its place, not by its text.
- The menu at the cursor of a textarea needs a measured copy of the text, or stands at the field's edge: take the second when the first costs a dependency.
- Ctrl/Cmd+Enter sends, Esc in the field has its meaning from `discussions-panel`: with the menu open, Enter, Tab, Esc and the arrows are the menu's.
- For part 5, from the adviser: hold your first push until rust (ubuntu-latest), rust (windows-latest), server tests (PostgreSQL 15), server e2e and docker image have ended on `7012ec9c`; read each by its own line. No test of part 4 had run when it ended.
- The cure of `zoomTo` (DS-03.7) goes to develop with the fold #1286 as the same file, so a later merge of develop finds nothing to settle there.
- Begin with the check runs of `7012ec9c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/discussions/mention-text.ts`, `apps/web/src/lib/features/discussions/mention-choice.svelte.ts` (new, each with a Vitest file), `apps/web/src/lib/features/discussions/mention-menu.svelte` (new), `message-field.svelte`, `message-drafts.svelte.ts`, `message-text/read-message.ts`, `message-inline.svelte`, `plain-beginning.ts`, `apps/web/src/lib/server-api/discussions-client.ts`, `apps/web/src/lib/features/design-preview/preview-discussions.ts`, `apps/web/tests/server/discussions-mentions.spec.ts` (new).

1. **`mention-text.ts`**: from the field to the stored text and back, with the places moving as text is typed before, in or after them.
2. **The menu**: a combobox of the field with a listbox, names that begin with what was typed first, then those that hold it; nothing found closes it.
3. **The people** are read once when the first `@` is typed, and again when the panel is opened anew.
4. **In a message** a mention is an element of its own, one's own mention marked; "Deleted account" for one that is gone; inside code it is the name as text.
5. **A refusal** `mention_not_allowed` keeps the text and says that somebody mentioned cannot open the diagram any more.
6. **The preview** with the menu open, a message with mentions, light and dark, axe.

## Steps

1. `git pull` on `feat/discussions-live-and-mails`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-09.1 has Playwright tests on the server: by keyboard, by a click, after a rename, after a deletion and in a changed message.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- An unchanged message is sent back with the same characters.
- Tick this part in README Status and rewrite README Handoff.
