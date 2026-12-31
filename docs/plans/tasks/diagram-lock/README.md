# diagram-lock Lock a diagram (#418)

Task B8 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it a finished diagram can be locked against changes by mistake, in both modes, and one tab can be made read-only for itself.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue diagram-lock part N from docs/plans/tasks/diagram-lock/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/diagram-lock` | 2027-01-01 |
| Branch | `feat/diagram-lock` from `origin/develop` at `da571397`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#418] summary` | 2027-01-01 |
| Pull request | #1519 (draft; part 6 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #418 (DM-12); part sub-issues #1513 to #1518 (label `part`) | 2027-01-01 |
| Criteria | DM-12.1 to DM-12.9 (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/diagram-lock`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#418] merge develop into feat/diagram-lock"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/diagram-lock/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task merges only once 0.5.0 is released (`docs/plans/03-feature-scope.md`): the last part marks the pull request ready and the adviser waits with the merge.
- It never runs beside another task that changes the canvas, the right panel or how a diagram is saved (`merge-changes` and `offline-app` build on it).
- The core refuses, and the interface only shows it: no component is the one thing that keeps a locked diagram as it is.
- The lock guards against slips. No text says or suggests that it protects from a person.
- A table's own `locked` in the layout (TB-14) is another thing: names in the code say which one is meant (`isDiagramLocked`, never `isLocked` alone), and so do the words a person reads.
- The branch holds `feat/follow-and-draw-together` (#1482) from its beginning, and with it #1437, #1442, #1483 and `canvas-threads` (#1504), which all merge before this one. Never change what those branches brought because of a failure of theirs: name it in Handoff, the adviser passes it on.
- The owner allows lint and light tests on the laptop again for now (2027-01-01, until they say stop): eslint, svelte-check and the unit tests of the files a part changes, one at a time. Playwright, whole builds, whole suites and heavy cargo runs stay in CI. This goes before the rule above that forbids every check.
- A lint rule wants every name in the browser's storage through `storageName(...)` of `#lib/storage/storage-names.ts`. `own-ai-key` (#1512) runs beside this task: it takes the migration 0030, so this one takes 0031 or the next free one, and it alone changes the assistant's settings and panel.
- The names of files and functions below are those of 2026-12-30, before `proposals-panel`, `assistant-findings` and `canvas-threads`: look for them again before using them.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-design-preview.md` | opus | #1513 | The menu items, the lock and the read-only icon beside the save status in `/d/online-shop` (the look of DM-12.1, DM-12.3, DM-12.9) |
| 2 | `part-02-in-the-core.md` | opus | #1514 | Format version 9 with `settings.locked`, `diagram.lock` and every refusal (DM-12.2, the core's half of DM-12.1, DM-12.4 and DM-12.7) |
| 3 | `part-03-in-the-editor.md` | opus | #1515 | Lock and unlock in the editor of the static build, read-only wherever it is opened, and what still works (DM-12.1, DM-12.3 in static mode) |
| 4 | `part-04-on-the-server.md` | opus | #1516 | The server refuses to change a locked diagram on every way, and says so in the list (DM-12.5's and DM-12.6's Rust half, DM-12.7 and DM-12.8 at the routes) |
| 5 | `part-05-with-others-on-the-diagram.md` | opus | #1517 | Everybody sees the lock at once, nothing typed at that moment is lost, and Apply waits (DM-12.3 on the server, DM-12.5 to DM-12.8 in the browser) |
| 6 | `part-06-read-only-for-one-tab-and-ready.md` | opus | #1518 | View > Read-only in the editor, the keyboard, the texts and the pull request ready (DM-12.9) |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 In the design preview (2027-01-01; Playwright has not run yet, see Handoff)
- [ ] Part 2 In the core
- [ ] Part 3 In the editor
- [ ] Part 4 On the server
- [ ] Part 5 With others on the diagram
- [ ] Part 6 Read-only for one tab, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/diagram-lock`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the lock is changed by one operation of its own, `diagram.lock { locked }`, and `settings.update` does not know the field. Reason: `docs/plans/09-core-interface.md` has it so, the refusal then has one exception instead of a look into a set of fields, and no patch can reach it through the settings.
- D3 (2027-01-01, adviser): a batch is judged by the document as it is before its first operation: when that is locked, only a batch that is exactly one `diagram.lock` runs. In a batch on an unlocked document `diagram.lock` may stand last, which is how a saved document that brings changes and the lock arrives.
- D4 (2027-01-01, adviser): `document.replace` always leaves the document unlocked, whatever its text says. Reason: DM-12.4 for a restored version; and every settings value in the undo history is then one of an unlocked document, so no undo or redo can lock or unlock.
- D5 (2027-01-01, adviser): the server keeps `is_locked` beside the fields of the diagram list, written with each document. Reason: the list and the dashboard have to know it without the document (SV-06.6), and a `PUT` is judged without reading a document that is not locked.
- D6 (2027-01-01, adviser): View > Read-only is a value in the editor's state and nothing else: not in the document, not in the address, not in the browser's storage.
- D7 (2027-01-01, part 1): on a locked diagram and in a read-only tab, Save works while something is not saved, and Save as and Tag a version always do; only a level below edit takes them away. Restore and Delete version are disabled for each reason. Reason: DM-12.3 keeps Tag a version, and parts 3 and 6 need the other two.
- D8 (2027-01-01, part 1): with view or comment neither Lock diagram nor Read-only is in a menu, and the read-only mark is not shown: that person cannot change anything anyway.

## Handoff

- Done: part 1. `/d/online-shop` has File > Lock diagram (Unlock diagram once locked) and View > Read-only, both marks beside the save status, and `?show=locked`, `?show=read-only` and `&level=view`. Locking saves at once and is no undo step; undo waits and works again after unlocking.
- Checked by the adviser on the commit, its choices D7 and D8 and the light tests it ran; no browser test of it has run yet
- Part 2 is under way: format version 9 with `settings.locked` is in, both upgrade steps and all fixtures too (`merge-changes` can take it); `diagram.lock` and every refusal are written too and wait for the first run of the Rust tests.
- Left: the rest of part 2, parts 3 to 6.
- What later parts use: `DocumentLockButton` (`document-lock-button.svelte`) shows both marks, and `EditorTopBar` takes them as `documentLock`; without it, as in the real editor now, nothing shows. `onUnlock` left out makes the lock no button. The command ids are `file.lockDiagram` and `view.readOnly`, already placed in `menu-bar.svelte`; the real editor registers neither yet. The words are `editorMessages.diagramLock`. `HistoryPanel` has `isTaggingKept` for D7.
- The preview keeps three reasons apart, `isLevelBelowEdit`, `isDiagramLocked` and `isTabReadOnly`, and derives `isReadOnly` from them.
- When a mark's button goes away with what it ended, the top bar takes the focus (part 6 checks the same on the real editor).
- Changed for both canvases, since the bar had no room: from 1024 px a long save status is now cut with dots, where it ran under the view switch before, and below 640 px the menu names stand closer together. At 360 px a person with view on a locked diagram sees both icons but almost nothing of the name.
- Checked on the laptop: the unit tests of `preview-diagram.svelte.test.ts` and `history-panel.test.ts`, eslint and svelte-check on this part's files, and the top bar measured in a browser at 360, 640, 1024 and 1280 px.
- Not run yet: every Playwright test, so `diagram-lock-preview.spec.ts` too, and the pixel comparisons that show the top bar. CI on this part's commit is open. The last commit pushed before it (`646e5dab`, plan only) had 4 check runs, two of them still open and none failed, so it says nothing about the code: part 2 reads the first full run. The push also brings the merges of `canvas-threads` and `follow-and-draw-together`, whose failures are theirs.
- Decisions: D7, D8.
- Files: `apps/web/src/lib/features/shell/` (`document-lock-button.svelte`, `editor-top-bar.svelte`, `menu-bar.svelte`), `command-registry.ts`, `editor-messages.ts`, `history-panel.svelte`, `design-preview/preview-diagram.svelte.ts` and `preview-editor.svelte`, `apps/web/tests/e2e/diagram-lock-preview.spec.ts`. The changelog waits for part 6.
- Open questions: none.
