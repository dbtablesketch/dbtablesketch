# Part 3: Share a private embed

## Goal

A person finds the embed of a private diagram where that of a public one is.

## Read first

1. This plan's README and part 2's Handoff.
2. SH-05.1, SH-02.1 and SH-03.1 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. DC-06.4 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `share-menu.svelte` disables Copy link, Copy as Markdown and Embed while the diagram is private, with one reason below them; `embed-dialog.svelte` takes a `shareId` and offers Canvas and Docs. The design preview uses both.
- A preview of the frame inside the dialog is of the app's own origin, where the cookie works, but the private embed asks to sign in all the same: decide what the dialog shows, and record it.
- Tests that read the disabled entries are found with `grep -rn 'publicFirst\|Make the diagram public' apps/web`.
- All JavaScript was at 981,960 of 990,000 bytes after `places-and-folders`.
- This is the first full run for parts 1 and 2: expect tests to mend, and mend them in commits of their own before the new work.
- `AGENTS.md` names the preview of the canvas (`/d/online-shop`) as the owner's reference. Its Embed dialog changes here with the real one, since both render the same component: say in Handoff what a person sees there, for the owner.
- Begin with the check runs of `6684c4f9`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/sharing/` (`share-menu.svelte`, `embed-dialog.svelte`, `share-link.ts`, `diagram-access.svelte.ts`), `apps/web/src/lib/i18n/share-messages.ts`, the design preview's Share, `apps/web/tests/server/sharing-embed.spec.ts`, `CHANGELOG.md`, `docs/plans/acceptance/05-sharing-teams.md` (SH-02.1's words on Embed).

1. **The menu**: Embed works while the diagram is private, for everybody who can open it; Copy link and Copy as Markdown stay disabled, and the line below them speaks only of those.
2. **The dialog** of a private diagram: "Private embed, for people with access", one sentence that a viewer signs in within the page, and the snippet with `/embed/d/<diagram id>`; no Docs. A public one stays as it is.
3. **Changing the visibility** while the dialog was open before shows the right snippet the next time.
4. **SH-02.1** says what the menu does now: reword it, and leave its tick to the adviser.
5. **The changelog**, the size budget with its numbers, and the pull request's description.

## Steps

1. `git pull` on `feat/private-embeds`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- SH-05.1 has a Playwright test that puts the copied snippet into another site's page and opens the diagram through it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of the dialog in both themes and at a width of 360.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
