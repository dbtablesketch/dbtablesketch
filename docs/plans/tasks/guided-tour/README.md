# guided-tour A guided tour (#345)

Task B10 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0, static and server mode. After it somebody new sees the finished editor in a few minutes, and nothing of theirs is touched.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue guided-tour part N from docs/plans/tasks/guided-tour/README.md.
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
| Worktree | `worktrees/guided-tour` | 2027-01-01 |
| Branch | `feat/guided-tour` from `origin/develop` at `f90ff476`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#345] summary` | 2027-01-01 |
| Pull request | #1547 (draft; part 4 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #345 (NV-10); part sub-issues #1543 to #1546 (label `part`) | 2027-01-01 |
| Criteria | NV-10.1 to NV-10.6 (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/guided-tour`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#345] merge develop into feat/guided-tour"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/guided-tour/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Part 1 runs beside `merge-changes` (#1528) and `offline-app` (#1542): it only adds to the design preview and to `features/guided-tour/`, and leaves every other file of the editor as it is but for the lines the preview needs. Parts 2 to 4 start only when both are in develop, and part 2 merges develop in first; the adviser starts it then. The task merges after every other feature of 1.0.0, since it shows the finished editor; only `stable-release` comes after it.
- A lint rule wants every name in the browser's storage through `storageName(...)` of `#lib/storage/storage-names.ts`.
- CI has a long queue: push once at the end of a part, not after every commit. This goes before the rule above about pushing after every commit.
- The tour shows the editor and never changes how the editor works: a step points at a control that is there for everybody.
- The tour's page writes nothing: no diagram, no draft, no version, no setting of the editor (panels, view, theme of the grid), and no request that writes on a server.
- Nothing opens, moves or asks by itself. The card is the only offer, and it goes away for good.
- The names of files and functions below are those of 2026-12-31, before most of the other tasks of 1.0.0: look for them again before using them.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-design-preview.md` | opus | #1543 | The card, the steps and the end in `/d/online-shop` (the look of NV-10.1, NV-10.4, NV-10.5) |
| 2 | `part-02-a-page-that-keeps-nothing.md` | opus | #1544 | `/tour` with the editor on a copy of the Online shop, and Help > Take the tour (NV-10.2, NV-10.3) |
| 3 | `part-03-every-step-at-its-control.md` | opus | #1545 | The steps on the real editor, forward, back and to the end (NV-10.4, NV-10.5) |
| 4 | `part-04-the-card-keyboard-and-ready.md` | opus | #1546 | The offer on both start pages, the tour by keyboard and for screen readers, and the pull request ready (NV-10.1, NV-10.6) |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 In the design preview (2027-01-01; CI on its commit still open)
- [x] Part 2 A page that keeps nothing (2027-01-01; committed and not pushed, so CI has not run on it)
- [x] Part 3 Every step at its control (2027-01-01; committed and not pushed, so CI has not run on it)
- [x] Part 4 The card, the keyboard, and ready (2027-01-01; built, not ready: committed and not pushed, so CI has not run on it and the pull request is still a draft; what is left is in Handoff)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/guided-tour`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): `/tour` renders the real `DiagramEditor` below a storage and a place of its own, as the playground's `/draw` layout does. Reason: the storage and the place are how the editor is told where it keeps things, so it needs no second editor and few questions of its own.
- D3 (2027-01-01, adviser): that storage is in the page's memory and has the same interface, down to drafts, file links and versions. Reason: Save, Undo and History then work in the tour as they do later, and are gone with the page.
- D4 (2027-01-01, adviser): on a server the tour is a place of the kind `browser` too, so nothing goes live and nothing is asked of the server's diagrams; the step about sharing points at the Share button, which the place turns on for it. Reason: NV-10.3 allows no request that writes.
- D5 (2027-01-01, adviser): the answer to the card is kept in the browser, on a server under a name with the account's id, as the assistant's consent is (D33). Reason: no new table for one yes or no.
- D6 (2027-01-01, adviser): a step names its control by an attribute, `data-tour-stop="..."`, and not by its text or place. Reason: the test that walks through finds a control that was moved, and fails for one that was removed.
- D7 (2027-01-01, adviser): a step may open what it shows (the right panel's tab, Split, the import dialog's menu) and puts the editor back as it was when it is left. A dialog is not opened: the step points at the command that opens it. Reason: a dialog holds the focus, which the step needs.
- D8 (2027-01-01, adviser): the nine steps, ten on a server: the Tables list, the canvas, a relationship, the inspector, code, import, export, Issues, saving, and sharing. Reason: NV-10.4's list, in the order of a first diagram.
- D9 (2027-01-01, adviser): part 1 is built before the other features of 1.0.0 have merged. Reason: most of the time goes into waiting for CI, and the owner wants it used for building (2027-01-01); part 3 looks once more whether each text is true of the finished editor.
- D10 (2027-01-01, part 1): import and export point at the File menu's button with the menu closed, and so does saving below 1024 px, where the top bar has no save status (`narrowStop`). Reason: an open menu holds the focus as a dialog does (D7).
- D11 (2027-01-01, part 1): the bubble has a small placement of its own, `tour-bubble-place.ts`, and not Bits UI's Popover. Reason: that one covers a control that leaves no side free, as the canvas or a panel on a phone; here the bubble then stands at the bottom and only the part of the control above it is lit.
- D12 (2027-01-01, part 1): the dimmed page is not blocked. Reason: the tour's diagram is a copy, and somebody may try what a step says at once.
- D13 (2027-01-01, part 2): the tour's storage is the browser's own classes over a small database in the page's memory (`memory-database.ts`), and not second classes behind interfaces. Reason: saving, drafts, file links and versions behave as they do elsewhere, the tests of the browser's storage run on it, and no type changed in the files that `merge-changes` and `offline-app` work on.
- D14 (2027-01-01, part 2): what the editor remembers beside the diagrams (panels, view, preferences, last copy, unchanged templates) is `AppStorage.rememberedValues`, in the page's memory on `/tour`. So the tour begins with the default layout for everybody, whatever somebody has chosen for their own diagrams.
- D15 (2027-01-01, part 2): one property of the place, `isKeptNowhere`, turns off what needs a diagram that outlasts the page: the question before leaving, Docs, a version's page, Copy link to column, Open, Switch diagram, Make a copy, Save to account, and the tools for an agent with their switch.
- D16 (2027-01-01, part 2): Share on `/tour` makes the link that holds the diagram, on a server too, where the playground's link would be a `POST`. Reason: NV-10.3.
- D17 (2027-01-01, part 3): the stage gets into the editor through one property of `DiagramEditor`, the snippet `overEditor`, drawn inside the open editor, where it finds the panels, the selection and the canvas in the editor's context. Reason: nothing in the editor asks whether this is the tour, and its code stays with the tour's page.
- D18 (2027-01-01, part 3): both editors open their panels and views through one stage, `layout-tour-stage.ts`; each adds only how it selects a table and moves the canvas. In the preview too, only the Inspector's step now puts the selection back, so what somebody selects during another step stays selected.
- D19 (2027-01-01, part 3): the control is measured after a change of the document (a `MutationObserver`), a resize or a scroll, at most once per frame, in place of in each frame.
- D20 (2027-01-01, part 3): `narrowStop` is `standInStop`, pointed at whenever the step's own control is not on the page or, for a line, outside of what the canvas shows. The relationship's is the canvas.
- D21 (2027-01-01, part 3): every line of the canvas has the mark, and the canvas moves to the tables customers and orders, found by name. The step then points at the first line that is in view, which may be another one than theirs. Reason: the text is true of each, and the page knows a relationship only by its id.
- D22 (2027-01-01, part 4): the playground (`/draw` on a server) has no card. Reason: NV-10.1 names a browser in static mode and somebody signed in, and `/tour` on a server would send a visitor to the sign-in page.
- D23 (2027-01-01, part 4): on a server the card is for an account that can open no diagram at all. The dashboard knows only the place it shows, so the other places (Personal, Shared with me, each team) are asked for their lists, one after the other until one has a diagram, and only while the card is unanswered and the shown place is empty. Everybody else keeps the one list request of DM-01.1. When a place cannot be read there is no card on that visit.
- D24 (2027-01-01, part 4): the account's id comes from the account menu, which asks who is signed in anyway (`onUserRead`), so the page sends no request of its own for it.
- D25 (2027-01-01, part 4): the focus goes to the bubble itself and not to its title. Reason: a screen reader then says the title, "3 of 9" and the text as the dialog's name and description. At the end, which has more to choose from, it goes to the title.
- D26 (2027-01-01, part 4): Tab and Shift+Tab stay among the bubble's buttons. The bubble is a region of the editor (`data-editor-region="tour"`), the last one, so F6 and Shift+F6 leave it and come back. Escape skips the tour from anywhere.
- D27 (2027-01-01, part 4): the card's words are in a file of their own, `tour-card-messages.ts`, so the start page loads none of the tour's.
- D28 (2027-01-01, last look): the message about a new version waits while a place keeps nothing (`isKeptNowhere`), and comes on the page after the tour. Reason: its Reload would begin the tour again and take what somebody tried in it.
- D29 (2027-01-01, last look): Install app is given to `createEditorCommands`, between Take the tour and About, in place of a registration of its own. Reason: the palette lists the commands in that order, so it and the Help menu agree, in the preview too.
- D30 (2027-01-01, adviser): `/tour` stays out of `app-prefetch.ts`. Reason: the worker of `offline-app` keeps its files, and NV-10.6 wants the tour's code on its page alone.

## Handoff

- **CI on `bbff2f4e`, the first run of parts 2 to 4** (run 53124114734, read by the adviser on 2027-01-01 at 17:20). Everything is pushed now, and the branch has develop at `6fca43f9`, `feat/merge-changes` at `ff8d2528` and `feat/offline-app` merged in (the last merge is local). 55 checks had passed, two had failed, and nine were open: `performance`, `e2e (app 4/6)`, the five `server e2e`, `server tests (PostgreSQL 15)` and `release site`. The logs are in `~/prefetch/dbtablesketch/adviser/logs/<job>.log`; another job's log, also while its run goes on: `~/prefetch/dbtablesketch/adviser/job-log.sh <job id>`.
  - `js` (job 164510236964): all JavaScript is 1,196,504 bytes of 1,190,000, nothing else failed. Look for an easy saving first; without one raise `totalGzipBytes` to 1,200,000 with a decision and the sentence in `$comment`, as `merge-changes` did in its D37. `feat/stable-release` takes the design preview out of the published app, which makes it smaller again.
  - `e2e (app 3/6)` (job 164510236767), five tests, each twice:
    1. NV-10.3, `guided-tour-keeps-nothing.spec.ts:42`: the only difference is `dbtablesketch.looked-for-new-version`, which every page that opens writes (PG-18.4, meant so). Leave that key out of `readEverythingStored`, as `readWholeBrowserStorage` in `version-pages.ts` does now, and only that one.
    2. NV-10.2 in the preview, `guided-tour-from-help.spec.ts:61`: "unsaved changes" became "saved now" while the tour was open. Find out which of the two saves (Autosave of the preview is one guess) and whether the test or the preview is wrong; the preview is the owner's reference.
    3. and 4. NV-10.6, `guided-tour-keyboard.spec.ts:150` at 360 and 1440 px: axe's `label-content-name-mismatch` on a collapsed table of the canvas (`.svelte-flow__node-table-collapsed`), at the step about the Tables list. It is the editor's own and not the tour's: see how the other axe tests of the canvas treat it, and follow them, by region as Handoff says.
    5. NV-10.4, `guided-tour-steps.spec.ts:109`: after Edit > Select all and Delete there are still 18 tables. Find out whether the key goes to the tour's card or the menu in place of the canvas. If a person would meet the same, it is a fault of the tour and is mended there.
- **How to go on**: mend these, read the jobs that were open when they have ended, then push once. Wait for CI on the new head without polling in the foreground, mend what it shows, write the pull request description (below) and leave the pull request a draft: #1528 and #1542 merge first. End with `Part 4 done:` and what is open.
- Done: part 4 is built. The card is on both start pages between the list and the templates, the tour goes by keyboard (D25, D26), the end takes the focus at its title, and `scripts/bundle-size.ts` fails a static or a server build in which another page than `/tour` loads a part of the tour.
- **`feat/offline-app` is merged in at `908b914f`** (with `feat/merge-changes` in it), and what needs both is built: D28 to D30. Everything since part 2 is **committed and not pushed**, and `gh pr ready` has not run. On `5a75722e` the checks were looked at before the merge: 36 passed, 25 still queued, none failed.
- Run here and passing after the merge: eslint on the changed files and the files that had conflicts, and the unit tests of `lib/commands/`, `lib/storage/`, `web-app-manifest.test.ts` and the features `offline-app`, `guided-tour`, `shell`, `diagrams` and `design-preview`. They need the built WebAssembly modules, which were copied from the worktree `offline-app` (same Rust code; git ignores them). `scripts/bundle-size.test.ts` and the tests of `features/dashboard/` passed in part 4 and were not run again.
- **For `offline-app` (#1542): its own branch fails `storage-names.test.ts`**, since the list lacks `dbtablesketch.looked-for-new-version`. It is added here, after `dbtablesketch.invitation-token`; the same line there merges without a conflict.
- Not run: svelte-check, every Playwright test and the builds, for parts 2 to 4 and for the merge. Nobody has opened the card or `/tour` in a browser yet.
- Left: the last look, in this order:
  1. Merge develop in once `merge-changes` and `offline-app` are there.
  2. Push, every check green, put `~/prefetch/dbtablesketch/guided-tour/body.md` into #1547, then `gh pr ready 1547`. That text was written before the merge: add the message that waits, the order in Help and the tests in `tests/offline/`.
- Look first, if CI fails: axe on the steps (the whole page is checked, the dimmed editor too; a finding of the editor's own is left out by its region and not by the rule), the count of canvas places with reduced motion, and `firstLoadGzipBytes` (182,224 of 190,000 on develop at `61d68c71`; the card's share is not measured). Of the tests in `tests/offline/guided-tour.spec.ts` the two with a second version first: each loads a whole version and takes the whole tour.
- Known gap: with reduced motion the end's dialog does not fade, but the page's dimming behind it does for 100 ms, as behind every dialog. It is the shared `dialog-overlay.svelte`, which this task left alone.
- The tests by criterion, none of which has run in CI but those of part 1:
  - NV-10.1: `e2e/guided-tour-card.spec.ts`, `server/guided-tour-card.spec.ts`
  - NV-10.2: `e2e/guided-tour-from-help.spec.ts`, `server/guided-tour.spec.ts`
  - NV-10.3: `e2e/guided-tour-keeps-nothing.spec.ts`, `e2e/guided-tour-no-agent-tools.spec.ts`, `server/guided-tour.spec.ts`
  - NV-10.4 and NV-10.5: `e2e/guided-tour-steps.spec.ts`, `server/guided-tour-steps.spec.ts`, and `e2e/guided-tour-preview.spec.ts` for the preview
  - NV-10.6: `e2e/guided-tour-keyboard.spec.ts`, `scripts/bundle-size.test.ts`
  - With the installed app (PG-18.2, PG-18.4, PG-18.5, PG-18.7): `offline/guided-tour.spec.ts`; the order in Help: `offline/install-app.spec.ts`, `e2e/install-app-preview.spec.ts` and `editor-commands.test.ts`
- Files that the system hands over needed no code: only a page that began at the start page takes them (D19 of `offline-app`), and the manifest asks for a window for each file. A browser that does not know that wish would open a file in place of the tour when the tour was begun from the start page's card, as it does with an open diagram.
- What `/tour` keeps, and where: D13 to D15. View > Theme and the system clipboard are the two things that outlast it. The card's answer is under `dbtablesketch.tour-offer`, on a server with the account's id behind it.
- The changelog's line names the card now, `11-ui-architecture.md` has the card and the keyboard, and the comparison's row is from part 2.
- Decisions: D1 to D30.
- Files: `apps/web/src/lib/features/guided-tour/` (`tour-offer.svelte.ts`, `tour-offer-card.svelte`, `tour-step-bubble.svelte`, `tour-end.svelte`), `features/dashboard/` (`dashboard-tour-offer.svelte`, `has-any-diagram.ts`), `scripts/bundle-size.ts`.
- Open questions: none.
