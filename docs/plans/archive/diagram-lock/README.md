# diagram-lock Lock a diagram (#418)

Task B8 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it a finished diagram can be locked against changes by mistake, in both modes, and one tab can be made read-only for itself.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue diagram-lock part N from docs/plans/archive/diagram-lock/README.md.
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
- [x] Part 2 In the core (2027-01-01; the Rust code has not been compiled or tested yet, see Handoff)
- [x] Part 3 In the editor (2027-01-01; committed and not pushed, no Playwright test has run, see Handoff)
- [x] Part 4 On the server (2027-01-01; its Rust code has not been compiled or tested yet, see Handoff)
- [x] Part 5 With others on the diagram (2027-01-01; CI on its push is open and none of its Playwright tests has run, see Handoff)
- [x] Part 6 Read-only for one tab, and ready (2027-01-01; every check on `f66ac95d` passed, pull request #1519 is ready)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/diagram-lock`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the lock is changed by one operation of its own, `diagram.lock { locked }`, and `settings.update` does not know the field. Reason: `docs/plans/09-core-interface.md` has it so, the refusal then has one exception instead of a look into a set of fields, and no patch can reach it through the settings.
- D3 (2027-01-01, adviser): a batch is judged by the document as it is before its first operation: when that is locked, only a batch that is exactly one `diagram.lock` runs. In a batch on an unlocked document `diagram.lock` may stand last, which is how a saved document that brings changes and the lock arrives.
- D4 (2027-01-01, adviser): `document.replace` always leaves the document unlocked, whatever its text says. Reason: DM-12.4 for a restored version; and every settings value in the undo history is then one of an unlocked document, so no undo or redo can lock or unlock.
- D5 (2027-01-01, adviser): the server keeps `is_locked` beside the fields of the diagram list, written with each document. Reason: the list and the dashboard have to know it without the document (SV-06.6), and a `PUT` is judged without reading a document that is not locked.
- D6 (2027-01-01, adviser): View > Read-only is a value in the editor's state and nothing else: not in the document, not in the address, not in the browser's storage.
- D7 (2027-01-01, part 1): on a locked diagram and in a read-only tab, Save works while something is not saved, and Save as and Tag a version always do; only a level below edit takes them away. Restore and Delete version are disabled for each reason. Reason: DM-12.3 keeps Tag a version, and parts 3 and 6 need the other two.
- D8 (2027-01-01, part 1): with view or comment neither Lock diagram nor Read-only is in a menu, and the read-only mark is not shown: that person cannot change anything anyway.
- D9 (2027-01-01, part 2): `diagram.lock` that is not the last operation of its batch is not refused. The batch is judged by the document before it (D3), so nothing changes a locked document that way. Reason: one rule less in the core, whose size is bounded.
- D10 (2027-01-01, part 2): `apply` with `diagram.lock` waits until typed code was read, as `serialize` does. Reason: else the text of the locked diagram would say something its schema does not have. A saved text that does not match its locked diagram is written again only after unlocking.
- D11 (2027-01-01, part 2): `diagram.summary` answers `locked`. Reason: the editor of part 3 follows the lock as it follows the name.
- D12 (2027-01-01, part 3): pasting on a locked diagram does nothing and says nothing, while a dropped file is refused with "This diagram is locked.". Reason: the design preview does both so, and the preview wins.
- D13 (2027-01-01, part 3): locking a diagram that was never saved opens Save as, as Save does. With Cancel it stays locked on screen and not saved, and Save works.
- D14 (2027-01-01, part 3): locking says nothing when it was saved, since the mark shows it; screen readers hear "Diagram locked". A save that failed, a question of a changed file and a downloaded file are told as Save tells them.
- D15 (2027-01-01, part 4): who saves over a locked diagram from an older `base_revision` gets 409 `revision_conflict`, not `diagram_locked`. Reason: the newer revision is the first thing to know, and it brings the lock.
- D16 (2027-01-01, part 4): applying to a locked diagram answers `diagram_locked` before the review is made, and a closed proposal still answers `proposal_closed`. Reason: how a patch fits says nothing while nothing may change.
- D17 (2027-01-01, part 4): the core's `locked` is told as `diagram_locked` in `RefusedBatch::of_failure` alone; the core's own `not_applied` in the browser keeps `locked`.
- D18 (2027-01-01, part 5): what a lock refused is always told in RT-04.5's list, never in a toast, and the list then has Save as a copy. The copy is made from the document as the editor had it just before the lock, so it holds changes on the canvas, in the code and made offline alike, and the core needed nothing new. Changes of a page that is gone are copied from their recovery draft.
- D19 (2027-01-01, part 5): when somebody else's lock comes, the field a person types in is left first, so its text is a change like the others. A change that reaches the core after the lock is in the list too, and is made again on the copy.
- D20 (2027-01-01, part 5): a refusal says "Ada locked this diagram." when it is known who did, else "This diagram is locked.", both chosen by the code, never the core's message.
- D21 (2027-01-01, part 5): Edit on a dashboard card is off as a whole for a locked diagram, since the description is a part of the document as the name is. Edit there and Rename in the browser's list stay reachable by the arrow keys with the reason under them, as the AI menu does it.
- D22 (2027-01-01, part 5): `locked` is a storage problem of its own, so a rename or a save that the lock refuses says "This diagram is locked." everywhere.
- D23 (2027-01-01, part 6): View > Read-only is a reason in `isEditable`, not in `isInUseHere` as the part file says: that one would also take Save, Save as, Tag a version and Make a copy away, which D7 keeps. Turning it on and ending it is read out ("This tab is read-only.", "This tab is not read-only any more."); nobody sees these words, so the design preview has no such message.

## Handoff

- Done: part 6, the last. All 68 checks on `f66ac95d` passed, `performance` and `server e2e (3/5)` in a second attempt, and #1519 is ready to merge. This Status and Handoff are not committed: a push of the plan alone would start all of CI again.
- Made: View > Read-only, its mark and the reason "This tab is read-only." in the editor (`diagram-editor.svelte`: `isTabReadOnly`, `setTabReadOnly`, `lockReason`; `editor-commands.ts`: `tabReadOnly`), the changelog (the lock, Read-only, format version 9 in place of 8) and the landing page's row under Saving and versions.
- Checked on the laptop: eslint, prettier and svelte-check on the app, and `editor-commands.test.ts`.
- Tests by criterion:
  - DM-12.1: `e2e/diagram-lock.spec.ts`, `server/diagram-lock-playground.spec.ts`, the core's upgrade fixtures.
  - DM-12.2, DM-12.4: the core's Rust tests; DM-12.4 also in `e2e/diagram-lock.spec.ts` and `e2e/diagram-lock-what-works.spec.ts`.
  - DM-12.3: `e2e/diagram-lock.spec.ts`, `e2e/diagram-lock-what-works.spec.ts`, `e2e/diagram-lock-keyboard.spec.ts`, `server/diagram-lock.spec.ts`.
  - DM-12.5: `server/diagram-lock.spec.ts`, `server/diagram-lock-levels.spec.ts` and the server's Rust tests.
  - DM-12.6: `server/diagram-lock-at-the-same-moment.spec.ts` and the server's Rust tests.
  - DM-12.7: `server/diagram-lock-review.spec.ts`, `e2e/diagram-lock-what-works.spec.ts` and the server's Rust tests.
  - DM-12.8: `server/diagram-lock-lists.spec.ts`, `server/diagram-lock.spec.ts`, `e2e/diagram-lock-list.spec.ts`.
  - DM-12.9: `e2e/read-only-tab.spec.ts`, `e2e/diagram-lock-keyboard.spec.ts`, `server/read-only-tab.spec.ts`, `e2e/diagram-lock-preview.spec.ts`, `editor-commands.test.ts`.
- What the run on `b5f8ea28` showed, the first with the tests of parts 1, 3, 4 and 5: three tests with mistakes of their own, mended, and green on `88702e55`: the two of DM-12.5 with a live batch did not read the `access` message that follows a refusal for the level (RT-04.2), and the one of DM-12.1 with a full storage expected the server build's "not saved".
- Speed tests that missed 50 ms now and then on the same app code: RT-08.7 (51 and 53 ms) and PF-04.1 (63 ms the first time) on `b5f8ea28` and on the first attempt of `f66ac95d`; PR-03.7 (67 ms) on `b5f8ea28`; AI-03.4 (129 ms), CV-25.4 and DC-01.4 (`docs-public.spec.ts`, 75 and 69 ms) on the first attempt of `f66ac95d`. All passed on `88702e55`, `796be44f` and the second attempt. RT-08.7, PF-04.1 and DC-01.4 are not among the known flakes of this plan; they belong to what #1503 works on.
- `js` on `88702e55`: 1,163,089 bytes of JavaScript in total, over the 1,160,000 of then; #1482 raised it to 1,170,000 and is merged into this branch. The first load has 182,957 of 190,000, `core.wasm` 490,673 of 491,000.
- On `796be44f` every test job passed, `js` and `performance` too. `acceptance`, which runs after them, failed since `tests/diagram_lock.rs` was not in `databaseTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`; it is now, and with that run's reports the script passes and all nine criteria of DM-12 have passing tests.
- Left: for the adviser, the merge, the fold, ticking DM-12.1 to DM-12.9, and a look at the run on develop after it, since `own-ai-key` (#1512) merged after this run began and the two were not tested together.
- `server e2e (2/5)` on `88702e55` failed in AC-06.1 alone (`confirm-email.spec.ts`), an older test that did not wait for the sign-out, since "Sign in" is also in the name of the button it clicked. Mended in a commit of its own; `password-reset.spec.ts` and `playground.spec.ts` look for the button the same way, and were not looked into.
- Known limit: when a person is offline while the diagram is locked and unlocked again, the list can name a change as not applied that the server took, as RT-04.5 can for other refusals. Nothing is lost.
- A recovery offer that is still open when the tab is made read-only can still be restored: it is the person's own unsaved work, as Save is.
- One case from part 4: a diagram whose stored DBML text does not say what its schema has, and that is unlocked by a `PUT`, is refused when the editor wrote the text again after unlocking (D10). A live batch unlocks it.
- An older bug with an issue of its own, not mended here: #1530.
- Files: `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/commands/editor-commands.ts`, `apps/web/src/lib/i18n/editor-messages.ts`, the three new spec files of DM-12.9, `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`.
- Decisions: D23.
- Open questions: none.
