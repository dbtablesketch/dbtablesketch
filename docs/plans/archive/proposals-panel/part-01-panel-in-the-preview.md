# Part 1: The panel in the design preview

## Goal

The owner can look at the panel before it is in the editor.

## Read first

1. This plan's README.
2. PR-02 and PR-04.5 to PR-04.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The right panel in `docs/plans/11-ui-architecture.md`.
4. D30 in `docs/plans/04-decisions.md`, Who may and States.
5. The files the Code section names.

## Known facts

- The discussions panel is the pattern (`apps/web/src/lib/features/discussions/`): `discussions-tab.svelte`, `discussions-panel.svelte`, `thread-list-row.svelte`, `fake-discussions.ts`, and the way the preview shows it (`apps/web/src/lib/features/design-preview/`, `?show=`).
- The right panel has narrow windows and phones to fit: at 1,024 pixels the tabs stand beside the avatars.
- The days left are worked out from `expires_at`, and one that ends while the panel is open changes its state by itself.
- The person is null for a deleted account; it is sent through `api` or `mcp`.
- Example people in what somebody looks at (the preview, pictures) are the owner's, in this order: Shibbir, Raihan, Rezaul, Minhaz, Shakib, with `<name>@example.com` (owner, 2026-12-29). No other names are made up; Sara and Omar in the criteria only tell who does what.

## Code

Files: `apps/web/src/lib/features/proposals/` (new: `proposal.ts`, `proposals-panel.svelte`, `proposal-list.svelte`, `proposal-list-row.svelte`, `proposal-head.svelte`, `proposal-time.ts`, `fake-proposals.ts`), `apps/web/src/lib/i18n/proposal-messages.ts` (new), the preview, `apps/web/tests/e2e/proposals-preview.spec.ts`, `apps/web/tests/e2e/design-parity-proposals.spec.ts` (new).

1. **The row**: title, who and through what, when, state, days left while open.
2. **The head** of one proposal: message with its line breaks, who closed it and when, the decline reason, the buttons by level.
3. **Decline** with a reason of at most 500 characters or none; Reopen; Delete with a question.
4. **Empty, loading and failed**, and "This proposal does not exist anymore."
5. **The attack texts** of DS-10.2 and a message in Markdown in every place of a text.

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `proposals-preview.spec.ts` names PR-02.1 and PR-02.4 on the preview; the pictures are there in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No `{@html}` in the folder, as `no-html-from-text.test.ts` checks for discussions.
- Tick this part in README Status and rewrite README Handoff.
