# Part 3: Suggest changes

## Goal

An agent shows what it would change, and can change nothing.

## Read first

1. This plan's README and part 2's Handoff.
2. MC-08.3 and MC-08.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), AL-03 and AI-07.2 there too.
3. The Handoff of `change-review` (`docs/plans/archive/change-review/README.md`, or `tasks/` while it is not folded).
4. The files the Code section names.

## Known facts

- `changeReview.show` (`apps/web/src/lib/features/change-review/change-review-state.svelte.ts`) resolves when the person applied or closed it, and at once with `refused`, a reason and the operation's index. `onShown` is called when the review is there: that is the moment to answer. `isOpen` is true from `show` on.
- `readLinkChanges` (`apps/web/src/lib/features/diagram-links/link-changes.ts`) checks a patch from outside: its size, its depth, its shape. `take-to-ai/read-answer.ts` uses it for a chat's answer.
- The undo label is the caller's to give (D6 of change-review).
- `versionsReadOnlyReason()` in `diagram-editor.svelte` says why a person may not change the diagram, live changes of the level included. The tool is offered only while there is no such reason.
- Small, first: `notKeptLines` in `open-schema.ts` names a skipped statement as the core gives it. Look how long that can be (a dump's `INSERT` of megabytes): cut each entry to about 200 characters, or say in Handoff where the core already does.
- The laptop runs short of memory when two type checks run at once (2026-12-29): run `bun run check` once at the end, not between the steps, and nothing beside it.
- `suggest_changes` returns at `onShown`. When `show` is refused, `onShown` is never called: race the two, and leave no promise unhandled when the review is closed later.
- The operation's number in an answer is as the contract counts: say it as the review's words do ("change 2"), and which operation it is by its `op`.
- AL-03's rules for a proposal (what a patch may not hold, such as `diagram.update` or `records.set`, D30): a review that cannot show something must not let it through. Look at what `patch.review` refuses already, and name what else has to be refused here.
- Begin with the check runs of `1dc23341`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/agent-tools/suggest-changes.ts` (new), `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/e2e/agent-suggest-changes.spec.ts`, `apps/web/tests/server/agent-suggest-changes.spec.ts` (new).

1. **The input**: `title` and `patch`, by AL-03's rules for a proposal, the title's limit from its one source.
2. **The answer**: the changes are shown, their counts, and that the person decides. Another review is open: it says that one is waiting, and that one stays.
3. **What does not run**: the operation's number from the patch, and the reason.
4. **Offered or not**: levels view and comment, a version's preview, a read-only file, another tab that edits; it goes and comes back with a level that changes live.
5. **Before Apply** the document, the undo steps and the save status are as they were; after it, one undo takes all of it back.

## Steps

1. `git pull` on `feat/webmcp`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-08.3 and MC-08.4 have Playwright tests, the level ones on the server build, and a test compares the list of tools with the four names.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No answer of the tool can be read as if the change was made.
- Tick this part in README Status and rewrite README Handoff.
