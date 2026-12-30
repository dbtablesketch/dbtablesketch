# Part 10: Keyboard, the whole way, and ready

## Goal

A person sets a provider up, asks for a schema, looks at it, applies it and takes it back.

## Read first

1. This plan's README and part 9's Handoff.
2. The Handoffs of parts 1 to 9 (`git log -p docs/plans/tasks/assistant-panel/README.md`).
3. The files the Code section names.

## Known facts

- The changelog gets one entry for the assistant as a whole, with what `assistant-server` left out of it. `docs/wiki/` stays (AGENTS.md).
- `scripts/assistant/try-real-provider.ts` is run by a person with a key of their own; no release waits for it. Say in the pull request that nobody has run it, when that is so.
- The review's hook for tests (`review-hook.ts`) goes when nothing uses it any more.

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
