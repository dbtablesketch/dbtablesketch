# Part 9: Keyboard, attacks, and ready

## Goal

The panel works without a mouse, stands what people paste into it, and shows nowhere it should not.

## Read first

1. This plan's README and part 8's Handoff.
2. DS-02.7, DS-07.4, DS-10.2 and DS-10.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `region-cycle.ts` has F6; the right panel is a region already.
- The attack texts of part 1 are one list; an author's name and a table's name can hold them too.
- The shared view, its docs and versions, and both embeds are pages of their own (`features/sharing/`); the owner sees them signed in.
- Escape in the editor clears the selection and closes menus: in the field it must do only what DS-02.7 says.
- `presence` (#1243) is about to merge: its last checks run. Wait for its merge on `develop` before this part's last push, merge develop in (both sides stay in `diagram-editor.svelte`, `preview-editor.svelte`, `right-panel.svelte` and `performance-budgets.json`) and measure all JavaScript of the static build. When both need more than 1,040,000, the budget goes up once to what they need plus about 5 kB.
- After that merge look once in the design preview that the avatars and the Discussions tab stand side by side at 1,024 pixels.
- The first push of this part waits until `server e2e` and both `rust` jobs have ended on `21a29c28`, as before.
- The pull request's description names what `discussion-badges` and `discussions-live-and-mails` still bring, and has no closing word for issue 177.
- The adviser merges when every check on the head commit is green, so nothing is pushed after `gh pr ready`.
- Begin with the check runs of `21a29c28`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/discussions/`, `apps/web/tests/server/discussions-keyboard.spec.ts`, `apps/web/tests/server/discussions-attacks.spec.ts`, `apps/web/tests/server/discussions-nowhere-in-public.spec.ts` (new), `CHANGELOG.md`, `docs/plans/11-ui-architecture.md`.

1. **By keyboard**: F6, the tabs, the list, a thread, sending, Esc in an empty field and in one with text, menus and dialogs giving the focus back; a new message in the open thread is announced once.
2. **Attacks** as message, author name and table name: only known elements, no attribute with `on`, no dialog, and no request to another origin, read from every request of the page.
3. **Slow and wide texts** at the panel's smallest width: no main-thread task over 50 ms, and nothing wider than the panel.
4. **Nowhere in public**: the shared view, its docs and versions and both embeds, signed out and as the owner: no tab, item or command, the shortcuts do nothing, no request below `/discussions` and no file of the panel. Leave a marked place for the badges.
5. **The whole way** in one test: a guest asks about a table, the owner answers and resolves, the guest reopens.
6. **A line in the changelog** and the panel's part in `11-ui-architecture.md` as it was built.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DS-02.7, DS-10.2 and DS-10.5 have Playwright tests on the server; DS-07.4 but for the badges.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every criterion of Base has a test that names it, or stands in Handoff as open.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
