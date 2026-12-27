# Part 1: The read-only editor

## Goal

A person who may only look opens the editor and can change nothing, and sees why.

## Read first

1. This plan's README.
2. TM-03.4 and SH-01.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D24 in `docs/plans/04-decisions.md` (rows A1 to A4).
4. The files the Code section names.

## Known facts

- `GET /api/diagrams/{diagram_id}` answers `access` (`view`, `comment`, `edit`, `admin`); `lib/storage/server-storage.ts` does not read it yet. `StoredAccess` there is another thing: the visibility and share id.
- `features/shell/diagram-editor.svelte` has one switch for editing, `isEditable()` (a newer file, the tab lock, presenting), which the canvas, Code mode (`isReadOnly` of `code-pane.svelte`), the commands (`create-diagram-commands.ts`) and History (`versionsReadOnlyReason()`) read.
- `canMakeCopy` in `create-diagram-commands.ts` is false while read-only; TM-03.4 wants Make a copy to work here.
- `session.isReadOnly` belongs to a newer file; the storage controller uses it for more than editing. A level is a reason of its own.

## Code

Files: `apps/web/src/lib/storage/server-storage.ts`, `apps/web/src/lib/features/diagrams/` (a small rule file for what a level allows, `diagram-storage-controller.svelte.ts`, `create-diagram-commands.ts`), `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/features/sharing/`, the design preview's editor, `apps/web/src/lib/i18n/people-messages.ts`, `apps/web/tests/server/access-read-only.spec.ts`.

1. **The level** is read with the diagram and kept beside its visibility; an answer without `access` counts as admin only for a diagram this person just made, else as view.
2. **One pure rule** says what a level allows: change, manage access, copy, export. It has unit tests for the four levels and for a diagram that is not on a server, which allows everything.
3. **`isEditable()`** asks it too. Nothing autosaves and no thumbnail or share image is sent below edit.
4. **The badge** "View only" or "Can comment" in the top bar, with a text for screen readers; one badge, not two, beside Public.
5. **Disabled**: Save, Tag a version, Restore, Import. **Working**: Docs, Export, Make a copy, History, selection, pan and zoom.
6. **With edit**: no Manage access in the Share menu, and no visibility in Diagram settings.
7. **The preview** shows the badge and the read-only editor by `?show=view-only` and `?show=can-comment`, as its other states.
8. **Tests** on the server build with a person for each level (grants through the API as `team-steps.ts` makes teams): SH-01.5's steps on the canvas, typing in Code mode, the menus, the server's revision unchanged, axe.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-03.4 has its Playwright test with a person for each of the four levels.
- Static mode behaves as before: its tests are unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No shortcut, menu, drag target or palette command changes the diagram below edit.
- Tick this part in README Status and rewrite README Handoff.
