# Part 8: Keyboard, attacks, the whole way, and ready

## Goal

A program proposes, two people see it, one applies it, and everybody can use it without a mouse.

## Read first

1. This plan's README and part 7's Handoff.
2. PR-02.4, PR-02.5 and VH-02.4.
3. The Handoffs of parts 1 to 7 (`git log -p docs/plans/archive/proposals-panel/README.md`).
4. The files the Code section names.

## Known facts

- `scopeHints` in `apps/web/src/lib/i18n/api-token-messages.ts` says what Read and write does: now it may say that changes are proposed and a person applies them.
- The answers of `/v1` give the review's address: this is the first time that it leads somewhere.
- The changelog gets one entry for proposals as a whole, with what `proposals-server` and `mcp-server` left out of it (D36 of `mcp-server`: neither the changelog nor the landing page says yet that an agent proposes changes through MCP and the API). The comparison on the landing page (`website/lib/landing/feature-comparison.ts`) gets its row. `docs/wiki/` stays.
- MC-04.3 wants "Sara, through MCP" in the panel: `mcp-server` has merged and has its Rust half, so the test in a browser is written here.
- The question before Apply without a live connection (`apply-without-live-dialog.svelte`, part 6) is in the editor alone: `PreviewProposals.applyQuestion` is always null. Give the preview a `?show=` that asks it, with something unsaved and without, so that the owner can look at it (CV-19), and take the dialog into the keyboard and axe tests.

## Code

Files: `apps/web/tests/server/proposals-keyboard.spec.ts`, `apps/web/tests/server/proposals-attacks.spec.ts`, `apps/web/tests/server/proposals-whole.spec.ts` (new), `apps/web/src/lib/i18n/api-token-messages.ts`, `docs/plans/11-ui-architecture.md`, `CHANGELOG.md`.

1. **By keyboard** as VH-02.4, axe on the list and a review in both themes, announcements for what arrives.
2. **The attack texts** in title, message, reason and every name, in the list, the head, the review, the notices and the undo step: no link, no element, no dialog, no request.
3. **The whole way** with a real token: read, propose, the badge of two people, review, apply, undo, reopen, decline with a reason, and the program reads the reason.
4. **Nowhere else**: static build, shared view, embed.
5. **The docs** as it was built. Handoff has, criterion by criterion, which test proves it, and for `assistant-findings` and `diagram-lock` what the review can do now.

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it, or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `03-feature-scope.md` says that betas may be released again.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
