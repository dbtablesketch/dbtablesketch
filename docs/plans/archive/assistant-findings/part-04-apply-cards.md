# Part 4: Apply one, or several together

## Goal

A person takes the findings they agree with, each once, on the diagram as it is now.

## Read first

1. This plan's README and part 3's Handoff.
2. AI-04.4, AI-04.5, AI-07.3 and AI-07.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The cards' changes were made against the diagram at the moment of the answer: two of them can touch the same column, or make the same index.
- Made objects have ids from the server; the same id twice in one list is refused by the core.
- Checking all open cards after each change costs one `patch.review` for each: at most once a second and only while the panel is open, in the worker, with 30 cards on 2,000 tables measured in CI.
- One undo step for one card and for several together, with the label "Apply the assistant's changes".
- Part 3's Handoff, For part 4, says where the operations are. A finding's ids are given once by the server, so a card that was applied and undone can be applied again, and "already there" (D5) is a review that lists nothing.
- What is applied is what the card lists at that moment: when the diagram changed after the rows were read, read them again and show them before anything is applied, as the review does with its digest.
- Several cards together: their operations in the order of the cards, tried as one list. When that fails, find the two that do not go together by trying pairs only among the chosen ones, and with a bound, so that 30 chosen cards on 2,000 tables do not hold the worker.
- The rows of an open card have to follow the diagram now too, at the same pace as the check (at most once a second, only while the panel is open).
- Work locally: nothing is pushed (README, Local only for now). This part should need no Rust. Another session works beside this one on the presentation and presence files: leave those alone, and keep changes in `diagram-editor.svelte` small.
- No test of parts 1 to 3 has run.

## Code

Files: `apps/web/src/lib/features/assistant/finding-checks.svelte.ts` and its test (new), `apps/web/src/lib/features/assistant/finding-card.svelte`, `apps/web/src/lib/features/assistant/suggestion-review.ts`, `apps/web/tests/server/assistant-apply-findings.spec.ts` (new).

1. **Apply** on a card, once, also with two quick clicks.
2. **Review selected**: one review of all, one step; two that do not go together are both named and nothing is applied.
3. **After a change** by oneself or somebody else: done, does not fit with the reason, or still open.
4. **Undo** opens the cards again.

## Steps

1. `git pull` on `feat/assistant-findings`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-04.4 and AI-04.5 have tests that name them, AI-04.5 with two people.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No card is applied that lists something else than what is applied.
- Tick this part in README Status and rewrite README Handoff.
