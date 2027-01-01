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
- [ ] Part 3 Every step at its control
- [ ] Part 4 The card, the keyboard, and ready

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

## Handoff

- Done: part 2. `/tour` opens the real editor on a copy of the Online shop in the page's memory, in both builds, with the steps whose controls the real editor has marked and shows by itself: the Tables list, import, export, Issues and saving (five). Help > Take the tour and the command palette open it in a new tab, in the design preview too. A server sends somebody who is not signed in to the sign-in page, as for every page but the public ones.
- `feat/merge-changes` is merged in at `fba38952`; the one conflict, a comment in `preview-editor.svelte`, keeps both sides. This branch merges after that one.
- **Committed and not pushed**: when this part began, the check runs of `5a75722e` were all queued, so there was no failure to fix. The adviser reads that run, then pushes.
- Run here: eslint on the changed files, and the unit tests of `features/guided-tour/`, `lib/storage/`, `editor-commands.test.ts` and the layout and view states, all passing.
- Not run: svelte-check, every Playwright test (new: `guided-tour-keeps-nothing`, `guided-tour-from-help` and `guided-tour-no-agent-tools` in `tests/e2e/`, `guided-tour` in `tests/server/`) and the builds. Nobody has opened `/tour` in a browser yet, nor looked at part 1's pictures (`tour-*.png` in CI's `pictures-*` artifacts). The tests in `lib/commands/` and `lib/state/` that start the real core fail in this worktree, which has no built `core.wasm`; CI builds it.
- What the editor keeps past the diagrams, and where it goes on `/tour`: the layout, the view of a diagram, `SavingPreferences`, `ViewPreferences`, unchanged templates and the last copy go to memory (D14). The browser is not asked to keep its storage, so `storage-persistence` is not written. The tab lock is a Web Lock and a channel, which store nothing. The switch of the agent's tools is not shown. Left as they are: View > Theme, which is the whole app's choice and stays when somebody changes it in the tour, and the system clipboard. The other names in `storageName(` belong to other pages (accounts, dashboard, tools, the assistant).
- Checked by the adviser on the Handoff, D13 to D16 and the changes in the editor and the storage were read; nothing of this part has run in CI
- Left: parts 3 and 4.
- For part 3: `guided-tour-page.svelte` has the list `stopsInEditor` and a `stage` that does nothing; both go once the real editor has its own `TourStage` (`preview-tour-stage.ts` is the pattern) and marks on the canvas region, a relationship's line and Share (`snapshot-share.svelte` has no `data-tour-stop`, only `share-menu.svelte` does). The steps are then `tourSteps({ isOnServer: isServerMode })`. `DiagramEditor` provides its layout inside itself, so the page above it cannot reach it: the stage needs a way in. The step about sharing speaks of who can open the diagram, while Share on `/tour` opens the snapshot link (D16). On a narrow screen both panels begin closed, so the steps at the Tables list and Issues light nothing until the stage opens them. Lines drawn without an element of their own (`plain-lines-layer.svelte`) cannot be pointed at. The texts were checked against `docs/wiki/` and the code only (D9).
- For part 4: each step's bubble takes the focus already, as a dialog labelled by its title and described by its number and text, and nothing moves with an animation. While it has the focus the editor's shortcuts rest, as in every dialog. axe has run on no step yet, only on the end and the card. `app-prefetch.ts` does not load `/tour`, since `offline-app` changes that file: without a network the tour does not open.
- The changelog has its line and the landing page's comparison its row. `tests/e2e/guided-tour-pages.ts` has the steps that both builds share.
- Decisions: D1 to D16.
- Files: `apps/web/src/lib/features/guided-tour/`, `apps/web/src/routes/tour/`, `lib/storage/remembered-values.ts`, `storage-context.ts`, `diagram-place.ts`, `features/shell/diagram-editor.svelte`.
- Open questions: none.
