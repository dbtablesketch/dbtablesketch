# Part 6: Apply, Undo all, Ask again

## Goal

One click applies the whole suggestion, and one takes all of it back or says why not.

## Read first

1. This plan's README and part 5's Handoff.
2. AI-07.4, AI-07.6 and AI-03.1 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), PR-04.4 and RT-05 in `docs/plans/acceptance/05-sharing-teams.md`.
3. The files the Code section names.

## Known facts

- Applying is a batch of this person like any other, with the label "Apply the assistant's changes": no route of the server applies a suggestion.
- Undo all works only while the step is the newest of the person's undo history; Ctrl/Cmd+Z does the same and has to set the message to Undone, and Redo to Applied.
- Somebody else's change to what was applied refuses the undo as a whole, naming who (RT-05.5's way).
- After a reload the undo history is gone: the message still says Applied, and Undo all is off with the reason.
- Found by the adviser in part 5, fix it first with a unit test: D19 has a gap. `continueAnswer` sets `viewProblem` only when `answer.suggestion` is there. While a cut off answer is still being counted (`#offerChanges` waits for the names and the core) its suggestion is null but its changes are kept, so Continue pressed then sends them, and the count that ends afterwards offers the old suggestion with View changes on. Applied from there, the new answer makes the same tables once more. Hold it for the whole Continue whatever the count's state (for example by asking whether the running question continues that answer when the suggestion is made), and refuse the old one's Apply too.
- `proposals-server` (#1381) is about to merge into `develop`. Look with `git fetch` before your first push: when it is there, merge `develop` in first (`git merge origin/develop -m "chore:[#191] merge develop into feat/assistant-panel"`), keeping both sides. Both change the live connection's messages. After the merge the server's migration 0027 is taken.
- Undo all, Undo and Redo have to agree on one state: what sets the message to Undone or Applied is the undo history, not the button. Two quick clicks on Apply or on Undo all do it once.
- Begin with the check runs of `3ca133a4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/assistant/applied-suggestions.svelte.ts` (new), `apps/web/src/lib/features/assistant/assistant-chat-state.svelte.ts`, `apps/web/src/lib/features/assistant/suggestion-line.svelte`, `apps/web/tests/server/assistant-apply.spec.ts`, `apps/web/tests/server/assistant-dialects.spec.ts` (new).

1. **Apply** and what others see, on a live connection and without one.
2. **Undo all**, Ctrl/Cmd+Z, Redo, and when it is off.
3. **Ask again** on the diagram as it is now, off while the changes are applied.
4. **The fixture of AI-03.1** (tables, keys, enums, a group, two notes) in each of the five dialects, as one undo step.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-07.4, AI-07.6 and AI-03.1 have tests that name them, AI-07.4 with two people.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A suggestion can be applied once, also with two quick clicks.
- Tick this part in README Status and rewrite README Handoff.
