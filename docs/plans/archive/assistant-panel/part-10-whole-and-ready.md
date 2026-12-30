# Part 10: Keyboard, the whole way, and ready

## Goal

A person sets a provider up, asks for a schema, looks at it, applies it and takes it back.

## Read first

1. This plan's README and part 9's Handoff.
2. The Handoffs of parts 1 to 9 (`git log -p docs/plans/archive/assistant-panel/README.md`).
3. The files the Code section names.

## Known facts

- The changelog gets one entry for the assistant as a whole, with what `assistant-server` left out of it. `docs/wiki/` stays (AGENTS.md).
- `scripts/assistant/try-real-provider.ts` is run by a person with a key of their own; no release waits for it. Say in the pull request that nobody has run it, when that is so.
- The review's hook for tests (`review-hook.ts`) goes when nothing uses it any more.
- Begin with the `server e2e` logs of `8013ae8c`: every task of `assistant-long-answers.spec.ts` has to stay under 50 ms, the kept chat of 200 messages has to be drawn whole and keep its reading place, and the two new browser specs of part 9 have never run to their end. Wait for these jobs before your first push. The 50 ms stay as they are; whoever may widen a speed limit is the owner.
- This part waits for every check on the head commit (68 on a pull request, `acceptance` and CodeQL among them) before `gh pr ready`. `develop` moves: merge it in once, before the last push, and not again when only docs came.
- The landing page's comparison (`website/lib/landing/feature-comparison.ts`) needs a row for the assistant in this pull request, wrapped in `mergedAfter("0.1.0-beta.3", ...)`, under Self-Hosted alone (AGENTS.md).
- One changelog entry for all of it, in the words of who uses it: what is sent, to whom, that nothing changes before Apply, and what the admin sets up.
- The first gap under "Not covered" (a chat of a diagram that is gone) can be closed here when it is small: a 404 at opening is the place.
- For the fold, write criterion by criterion which are proven whole: AI-01.1's page, AI-01.4 to AI-01.8, AI-03.1, AI-03.3 to AI-03.6, AI-06.6, AI-07.1 to AI-07.6, AI-09.1, AI-09.3 to AI-09.5, AI-11.4 and AI-11.6.
- Begin with the check runs of `8013ae8c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/tests/server/assistant-whole.spec.ts`, `apps/web/tests/server/assistant-keyboard.spec.ts` (new), `docs/plans/11-ui-architecture.md`, `docs/plans/03-feature-scope.md`, `CHANGELOG.md`.

1. **By keyboard**: the menu, the consent, the field, Stop, View changes, Apply, Undo all; axe in both themes on the panel in each state; where the focus is after each.
2. **The whole way** with the fake provider, from the admin's page to the undone step, with a second person who sees the change arrive.
3. **Nowhere else**: static build, `/draw`, shared view, embed.
4. **The docs** as it was built. Handoff has, criterion by criterion, which test proves it, and for `assistant-findings` and `own-ai-key` what they build on.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it, or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No text says that the assistant is right: the person decides.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
