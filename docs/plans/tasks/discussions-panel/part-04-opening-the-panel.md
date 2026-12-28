# Part 4: Opening the panel

## Goal

Every way to start a discussion opens the panel with the right object, on every keyboard layout.

## Read first

1. This plan's README and part 3's Handoff.
2. DS-02.1, DS-02.2, DS-07.6 and DS-10.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The comment at the top of `apps/web/src/lib/commands/shortcuts.ts`.
4. The files the Code section names.

## Known facts

- `;` is typed with Shift on a German keyboard (Shift+`,`). `Mod+;` ignores Shift there and `Mod+Shift+;` matches the same press, both as `key`, so two commands claim it. The plain one has to win: count a shortcut with an explicit Shift as a `code` match when the punctuation it names was itself typed with Shift. German Ctrl+Shift+# (index) must stay as it is. New discussion is then Ctrl+Shift+Ö there, by the key's position: say so in the test.
- `Mod+,` is Diagram settings.
- `shortcutMatch` is tested over layouts in `shortcuts.test.ts`; the sheet and the palette read the registry.
- `canvas-context-menu-view.svelte` is shared by both canvases. Its items are left out without an action, and a person who cannot change the diagram still gets Discuss with comment.
- `scripts/bundle-size.ts` measures the static build; the build for a server is made in the `server e2e` job. DS-10.6 needs a budget for the panel's files of that build (`performance-budgets.json`, `discussionsPanelGzipBytes`).
- `live-editor` is in this branch. In the editor `liveSaving` says whether one is live, and who may comment has a read-only editor with a live connection: the tab, Discuss and the shortcuts are there for them.
- The size of the static build decides first: 753 bytes were left before part 3. When the raise is needed, do it once for this whole plan, with the measured number, to the next 10 kB.
- `presence` (#1243) runs beside this and will touch `diagram-editor.svelte`, `preview-editor.svelte`, `canvas-view.svelte` and `menu-bar.svelte` too: keep the changes there small and in one place each.
- An object somebody just drew may not be on the server yet: only opening the field is this part's; waiting for the confirmation before the first message goes out is part 5's.
- Begin with the check runs of `6f7c63bd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/commands/command-registry.ts`, `apps/web/src/lib/features/discussions/discussion-commands.ts` (new), `apps/web/src/lib/commands/shortcuts.ts` and its test, `apps/web/src/lib/features/shell/menu-bar.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/features/canvas-ui/canvas-context-menu-view.svelte`, `apps/web/src/lib/features/design-preview/`, `apps/web/src/lib/features/discussions/load-discussions-panel.ts`, `scripts/bundle-size.ts` and its test, `performance-budgets.json`, `.github/workflows/ci.yml` (a step, no new job), `apps/web/tests/server/discussions-opening.spec.ts`, `apps/web/tests/e2e/discussions-static.spec.ts` (new).

1. **Commands** `view.discussions` (`Mod+;`, works while typing, closes the panel when it shows Discussions) and `discussions.new` (`Mod+Shift+;`), registered only where the diagram is on a server and the person signed in; the playground has none.
2. **What a new one hangs on**: the one selected table, group or note, else the diagram. With several, Discuss, New discussion's shortcut and the menu item are disabled with DS-02.1's sentence.
3. **Menu items**: Discuss for a table, a group and a note, Discuss the diagram on the empty canvas, on both canvases.
4. **Loading**: the panel, its state and the parser on first opening; the tab shows that it loads, and a failed load has Try again.
5. **The static build**: no tab, item, palette entry or line in the sheet, and no file of the panel, by its file list.
6. **The budget** set from CI's first number plus 10%, rounded up to the next kB.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-02.1 (each way), DS-02.2 (US and German) and DS-07.6 have tests; the size check fails for a panel over its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `diagram-editor.svelte` only wires: what can be decided elsewhere is in `features/discussions/`.
- Tick this part in README Status and rewrite README Handoff.
