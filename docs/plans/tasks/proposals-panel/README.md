# proposals-panel The Proposals panel (#185)

Task B6 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D30). After it people see what programs proposed, look at it on the canvas, and apply, decline or reopen it. Until it is merged no beta is released, since `proposals-server` lets a program send what nobody can see.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue proposals-panel part N from docs/plans/tasks/proposals-panel/README.md.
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
| Worktree | `worktrees/proposals-panel` | 2026-12-30 |
| Branch | `feat/proposals-panel` from `origin/develop` at `c7984835`; each part pulls it first | 2026-12-30 |
| Commits | `<type>:[#185] summary` | 2026-12-30 |
| Pull request | #1431 (draft; part 8 marks it ready) | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #185 (PR-02), with #186 (PR-03), #187 (PR-04), #188 (PR-05), #190 (PR-07) and #159 (VH-07); part sub-issues #1423 to #1430 (label `part`) | 2026-12-30 |
| Criteria | PR-02.1 to PR-02.5, PR-03.1 to PR-03.4, PR-03.6, PR-03.7, PR-04.3, PR-04.4, PR-04.8, PR-05.2, PR-07.3, PR-07.4, VH-07.3 and MC-04.3 (its half in a browser) (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/proposals-panel`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#185] merge develop into feat/proposals-panel"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/proposals-panel/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The review is `ChangeReviewState` (`docs/plans/11-ui-architecture.md`, Review of changes). It is extended for proposals and never copied; Take to your AI, the browser's agent tools and the assistant's panel keep their tests as they are.
- The static build holds no file and no text of the panel: it comes in through a loader that is undefined there, as `discussionsInEditor` in `features/discussions/load-discussions-panel.ts` does.
- What a program wrote (title, message, names, a decline reason) shows as the characters sent and nothing else.
- The preview (`/d/online-shop?show=proposals`) gets the panel and the review first, and the editor renders the same components (CV-19).
- The routes and the live message are `proposals-server`'s: `docs/plans/archive/proposals-server/README.md`, Handoff, says what they answer. What is wrong there is fixed there, with a Rust test.
- `mcp-setup-and-reference` (#1420) runs beside this task: leave `features/api-tokens/` of the app, `features/accounts/`, `features/api/` and `features/mcp/` of the server, and `website/` but for the comparison's row alone until it has merged.
- The assistant's panel is merged (`docs/plans/archive/assistant-panel/README.md`, Handoff, has a line for this task). Its code in `features/assistant/` stays as it is.
- Speed is measured in the `performance` job alone (`docs/plans/11-ui-architecture.md`), and a test that waits in a long list asks with a script.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed and no workflow is started or restarted until the adviser writes that it is over. This goes before every other line about pushing, pulling, CI and `gh pr ready` in this plan and its parts. Part 8 writes everything, runs the local checks, commits locally, ticks itself with "(written; CI is still to run)", names in Handoff each test of parts 6 to 8 that has not run, and ends. Its tab stays open: once there are runners the adviser writes there, and it pushes, mends what CI finds, writes the pull request description and marks the pull request ready.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-panel-in-the-preview.md` | opus | #1423 | The list with Open and Closed and one proposal's head, drawn from made-up proposals (PR-02.1's and PR-02.4's look) |
| 2 | `part-02-requests-and-state.md` | opus | #1424 | The client of the routes and the state behind the panel (PR-02.1, PR-04.7's half in the browser) |
| 3 | `part-03-in-the-editor.md` | opus | #1425 | The tab, the command, the badge, the link, live (PR-02.1 to PR-02.3, PR-02.5's loading) |
| 4 | `part-04-review-of-a-proposal.md` | opus | #1426 | The review for proposals: marks, list, steps, hide unchanged, layout (PR-03.1 to PR-03.4, PR-03.6, PR-05.2, PR-07.4) |
| 5 | `part-05-apply-and-undo.md` | opus | #1427 | Apply from the review, one own undo step, Reopen after it (PR-04.3, PR-04.4, PR-07.3) |
| 6 | `part-06-without-live-and-versions.md` | opus | #1428 | Apply after a save, and the version of VH-07 in the panel and the history (PR-04.8, VH-07.3) |
| 7 | `part-07-large-diagrams.md` | opus | #1429 | A review of 2,000 tables without a task over 50 ms (PR-03.7) |
| 8 | `part-08-whole-and-ready.md` | opus | #1430 | PR-02.4 and PR-02.5 in the editor, the way from a program to an applied change, the texts, the pull request ready |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 The panel in the design preview
- [x] Part 2 Requests and state
- [x] Part 3 In the editor
- [x] Part 4 A proposal on the canvas
- [x] Part 5 Apply, and its undo
- [x] Part 6 Without a live connection, and the version
- [x] Part 7 Large diagrams (written; CI has not measured PR-03.7 yet)
- [x] Part 8 Keyboard, attacks, the whole way, and ready (written; CI is still to run)

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/proposals-panel`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): a proposal's review asks the server for Apply in place of the core: `ChangeReviewState` gets the way to apply as part of the request it is shown with. Reason: the server takes the operations it stored (D30), while the list, the following and the digest stay the same.
- D3 (2026-12-30, adviser): the list asks the server again after a live message, at most once a second, and changes nothing in it by itself. Reason: the message is not kept and does not have all a row shows.
- D4 (2026-12-30, adviser): `?proposal=` is taken off the address once it was read, as `?discussion=` is, and only opens the review. Reason: PR-07.3, and a reload opens the diagram alone.
- D5 (2026-12-30, adviser): a new table's sample rows are said in the review with their number (D6 of `proposals-server`). Reason: a person can only answer for what they saw.
- D6 (2026-12-30, part 1): the specs of the preview are in `apps/web/tests/server/`, not in `tests/e2e/`. Reason: `tests/e2e/` runs on the static build, which has nothing of the panel; the assistant's preview is tested the same way.
- D7 (2026-12-30, part 1): where the labels of the right panel's tabs do not fit (28 letters together), only the open tab shows its label and the others their icons, with the label as name and title. Reason: Issues, History, Discussions and Proposals with two numbers need more than the panel's 288 pixels, and AI may come as the fifth. Four tabs with AI look as before.
- D8 (2026-12-30, part 1): a longer list has Show more, 50 at a time, in place of a window over the rows as the discussions have. Reason: at most 100 are open, and closed ones are looked up rarely.
- D9 (2026-12-30, part 2): after a decision whose answer was lost the proposal is read once, and what was found decides: made after all, somebody else was faster, or the failure itself. Deleting one that is gone already counts as done. Reason: a decision is never sent twice, and a person hears of a failure only when there was one.
- D10 (2026-12-30, part 2): the number on the tab is a class of its own, `OpenProposalCount`, which subtracts the listed proposals that have expired since the server told the number. Reason: the badge is there before the panel is loaded, and both follow the same clock.
- D11 (2026-12-30, part 3): `proposalsPanelGzipBytes` is 12,000: 10,354 measured, plus about 10%, rounded up to the next kB, as for the other two panels. Reason: PR-02.5 keeps its code out of what the editor loads.
- D12 (2026-12-30, part 3): the number and the panel are also read when the page becomes visible, and every 25 seconds without a live connection, as the discussions are. Reason: a write that another server on the same database took is not told, and some networks let no connection through.
- D13 (2026-12-30, part 3): View > Proposals has no key. Reason: PR-02.5 names none, and the palette finds it.
- D14 (2026-12-30, part 4): choosing a row opens the proposal's head in the panel, and Review changes there opens the review; a link opens the review at once. Reason: declining, deleting and reading a message need no canvas, and the assistant's suggestions open the same way.
- D15 (2026-12-30, part 4): the review shows the proposal's head above its list, with Decline, Reopen and Delete. Apply alone is the review's own button, and is not there for who may not decide or for a closed proposal. Reason: PR-07.4, and one component decides in both places.
- D16 (2026-12-30, part 4): Hide unchanged keeps a table that a row of the list leads to, as well as what PR-03.3 names: one that only moves, and the one in which a changed enum is shown. The lines of a changed table count as its lines. Reason: a step must never lead to something hidden.
- D17 (2026-12-30, part 4): "Edited since" says the value then and now in a line of its own above the change, which has the value now and the proposed one. Reason: the words for each field exist for two values.
- D18 (2026-12-30, part 4): `proposalsPanelGzipBytes` is 16,000: 13,765 measured with CI's WASM modules, plus about 10%, rounded up to the next kB. Reason: the review's head, its words and what a misfit says come with the panel.
- D19 (2026-12-30, part 5): the others' notice reads the proposal for its title, and who applied it by the id of `closed_by`. When that fails, nothing is said. Reason: the live message names nothing of what is in a proposal, on purpose, and the change itself is there.
- D20 (2026-12-30, part 5): the name of VH-07's version is written in the app too (`proposalMessages.versionBefore`), as the server writes it. Reason: Apply answers its id alone, and `apply-proposal.spec.ts` compares both names.
- D21 (2026-12-30, part 5): what a step's undo says is kept by the number of the step (`StepNotes`), so `followStep` stays in the assistant's folder. Reason: whoever undoes knows the number just before, so nothing has to be followed.
- D22 (2026-12-30, part 5): after a failed Apply at the server the reason stands where the notice is, and Apply stays on. Reason: a lost connection has to let the person try again, and what cannot be applied any more takes Apply away by itself.
- D23 (2026-12-30, part 5): the review closes once the change is in the diagram here, or 5 seconds after the answer. Reason: the view goes to what is new, which has to be there.
- D24 (2026-12-30, part 6, found by the adviser): an Apply whose answer was lost is sent again with its id only while the proposal still expires when it did then. Reason: opening it again, by anybody, is all that changes that time, and the id may be taken by then (`batch_id_taken`, which `pr_04_1_the_id_of_a_batch_applies_once` tests).
- D25 (2026-12-30, part 6): without a live connection Apply always asks, also with nothing unsaved. Reason: the diagram is loaded again, so every undo step ends, and the version is the only way back (PR-04.8).
- D26 (2026-12-30, part 6): the digest that is sent is the one of what the person saw, and the server compares it with what was just saved; when they differ the review looks again. No look of its own comes between the save and Apply. Reason: the server judges it anyway, and a digest taken after the save would apply something nobody saw.
- D27 (2026-12-30, part 6): while the server applies, the review does not close when its diagram is opened again; it looks at the editor after a failure. Reason: loading again is part of applying here, and the view goes to what is new only once that is there (D23).
- D28 (2026-12-30, part 6): changes from an earlier visit that are still offered (PG-08.3) have to be answered before Apply without a live connection. Reason: saving and loading again both drop that offer.
- D29 (2026-12-31, part 6): `proposalsPanelGzipBytes` is 18,000: 16,183 measured with CI's WASM modules, plus about 10%, rounded up to the next kB. Reason: parts 5 and 6 brought applying, its question and what is said when it fails; nothing of it is loaded before the tab is shown.
- D30 (2026-12-31, part 7): the document that a review draws is the core's answer read a second time, in place of a checked copy. Reason: looking for a newer format's parts in both files and copying one was about 55 of 70 ms, and the core writes nothing that this version does not know. A file of another format version still takes the old way, as compare mode always does.
- D31 (2026-12-31, part 7): PR-03.7 is measured with a real proposal, opened from the panel, in `review-speed.spec.ts`, with the limit and the second attempt that `live` in `performance-budgets.json` has for RT-01.9. Reason: that is the way a person takes, and a slow runner is dealt with as everywhere else.
- D32 (2026-12-31, part 8): the rows of the list are one Tab stop with the keys of the versions in History, from the same `version-list-keys.ts`. Shift+F10 does nothing, since a row has no menu. Reason: PR-02.5 says as VH-02.4.
- D33 (2026-12-31, part 8): a screen reader is told of proposals that are sent while the open list is chosen in the panel, once each, and of none that was reopened or decided about. Reason: a new one is what arrives; the head says a new state itself, and the number on the tab has the rest.

## Handoff

- Done: parts 1 to 8 are written. **Nothing after part 6 is pushed** (Local only for now, above): no test of parts 7 and 8 has run anywhere, nor the browser tests of part 6 named below. The pull request #1431 is still a draft, and its description is not written.
- Left: in the tab of part 8, once the adviser says that there are runners, push, read the check runs of the head commit, mend what they find, get PR-03.7 through three runs of `performance` one after the other, write the pull request description (plain bullets, the criteria below), wait for every check, then `gh pr ready 1431`.
- Checked here in part 8: format, lint and types of everything, without an error. No Rust changed. The panel's size was not measured: it was 16,183 of 18,000 bytes in part 6, and parts 7 and 8 added to it.

Part 8:

- The list (`proposal-list.svelte`): one Tab stop, Up, Down, Home and End (D32). When somebody else decides about the row that has the focus, the one in its place gets it, else the tab.
- `new-proposals.ts` says what is sent while the list shows (D33), in `[data-proposals-announcement]` of the panel.
- The preview asks before Apply at `?show=proposals-without-live` and `?show=proposals-without-live-unsaved`, for the owner's look. `apply-without-live-dialog.svelte` gives the focus back a task later, since Apply is still off in the moment the question closes.
- Texts: `scopeHints.read_write`, four entries in the changelog (a program proposes, the panel, moving a diagram, Hide unchanged) and the words about MCP there, the comparison's row (next release), `11-ui-architecture.md`, and `03-feature-scope.md` says that betas may be released again with this task merged.
- Shared by tests now: `mcp-steps.ts` (`callAgentTool`), `attackOperations` and `readTracesInReviewList` in `attack-steps.ts`, `reviewHead`, `reviewHeadButton` and `applyQuestion` in `proposal-steps.ts`, whose `sendProposal` takes a message last.

Tests that have not run:

- Part 6: `server/apply-proposal-without-live.spec.ts`, `server/proposal-version.spec.ts`, `server/apply-proposal.spec.ts`, `server/proposals-preview.spec.ts` and every other `server e2e`, with `e2e (app 1/6)` and `e2e (parity 2/3)`. In run 52812178985 (`bd8e535a`) these seven jobs got no runner. `js`, `performance` and the other seven `e2e` jobs passed there.
- Part 7: `reviewed-changes.test.ts`, `both-sides.test.ts`, `suggest-changes.test.ts`, `performance/review-speed.spec.ts` (new) and `performance/live-speed.spec.ts`. The browser tests of the review (`e2e/change-review-preview.spec.ts`, the server's proposal specs) have not run on the new way of drawing.
- Part 8, new: `new-proposals.test.ts`, `server/proposals-keyboard.spec.ts`, `server/proposals-attacks.spec.ts`, `server/proposals-whole.spec.ts`, `server/proposals-nowhere-in-public.spec.ts`, and two pictures in `server/design-parity-proposals.spec.ts`. Changed: `server/mcp-link.spec.ts`, `server/assistant-attacks.spec.ts`, `server/proposal-review.spec.ts`, `server/apply-proposal-without-live.spec.ts` (shared steps alone). `website/lib/landing/feature-comparison.test.ts` has a new row to read.

Criterion by criterion, which test names it (`apps/web/tests/server/` unless said), for the fold once they have passed:

- PR-02.1 `proposals-panel`, `proposals-preview`. PR-02.2 `proposals-panel`, `apply-proposal`, `proposals-whole`. PR-02.3 `proposal-link`. PR-02.4 `proposals-attacks`, `proposals-preview`. PR-02.5 `proposals-panel`, `proposals-keyboard`, `proposals-nowhere-in-public`, `tests/e2e/proposals-static`, and the sizes in `scripts/bundle-size.ts`.
- PR-03.1 `proposal-review`, `design-parity-proposal-review`, `tests/e2e/change-review-preview`. PR-03.2 and PR-03.4 `proposal-review`, `tests/e2e/change-review-preview`. PR-03.3 `proposal-review`. PR-03.6 `proposal-review`, `change-review-live`. PR-03.7 `tests/performance/review-speed`, **not proven yet**.
- PR-04.3 and PR-04.4 `apply-proposal` (PR-04.4 also in `proposals-whole`; its Rust half is the own undo of the core). PR-04.8 `apply-proposal-without-live`, `proposals-keyboard`. PR-05.2 `proposal-review`, with `proposals_on_newer_diagrams.rs`. PR-07.3 `apply-proposal`, `proposal-link`. PR-07.4 `proposal-review`, `proposals-preview`. VH-07.3 `proposal-version`, `proposals-preview`. MC-04.3 `proposals-whole`, with `mcp_proposals.rs`.

What the review can do now, for `assistant-findings` and `diagram-lock`:

- `ChangeReviewState.show` (`11-ui-architecture.md`, Review of changes) takes a snippet above the list (`about`), whether Apply is offered (`isApplyOffered`, asked again when what it reads changes), a question before Apply (`askBeforeApplying`), another way to apply (`applyReviewed`), changes that do not fit (`isShownWithoutFit`, `describeMisfit`) and a `signal` that closes it. Hide unchanged and "Edited since" are in every review.
- `changeRefusal` of the editor turns Apply off with a reason, and the review looks again once it is gone: that is the place for a locked diagram. The server judges a proposal's Apply by itself, so a lock has to be asked there too.

- **If a task is still over 50 ms**: read the log of "what the longest tasks of a review of many changes do" first, and the traces `review-opening.json` and `review-following.json` in the artifact `performance-results` (kept one day, with the source maps). Not measured, so guesses, in this order: the review's canvas and minimap being made in the same task as the answer of `session.open` or of the index (`DiagramIndex.load`, 2,000 entries), where a `nextTask` before `shown` is set would part them; then `session.open`, which copies the bytes once more after `JSON.stringify`; then reading a file of 3 MB, which only a worker makes shorter. No limit is widened.
- Without a live connection (`ProposalsState`, `applying-in-editor.ts`): Apply asks (`applyQuestion`, `apply-without-live-dialog.svelte`, drawn by the review's head), saves as before a version is tagged, sends the request and loads the diagram again (`loadAgain`), which waits until the canvas has it. A conflict at the save opens the save's own question and applies nothing. After a save, a failure begins with "Your changes were saved.". A connection that is given up while the change is awaited has the diagram loaded again too.
- `reviewedChanges` works `unchangedIds` out only when Hide unchanged is on, in one task; no speed test has it on. The review of a misfit reads the whole diagram once more for its names. `loadAgain` waits at most 10 seconds for the index.
- For the owner's look: the two questions of the preview named above; in the dark theme the chosen one of Open and Closed hardly stands out, as in the Discussions panel, nor does an unchecked checkbox in the review; with a long title and "Edited since" the review's buttons go to a second row at 1,440 pixels.
- Two things the editor does and the preview does not (CV-19): its undo of an applied proposal does not offer Reopen proposal, and applying there tags no version, so the head has no link then (the made-up applied one has). The preview has the tab only at `?show=proposals...`, and no View > Proposals.
- Known limits: with more than 50 open ones, the number does not know when those on pages that were not read expire, and the next answer of any list corrects it. When the number alone cannot be read, nothing says so. A proposal that expires while its review is open keeps Apply until something is read again; the server refuses it then. In the list of what was meant, a change that names other objects is left out when its own object is gone. When the diagram has to be loaded again between Apply and its change, there is no undo step, as for every step before a reload; the version is there. A version deleted while the proposal shows is said to be deleted once something is read again, such as when the tab is shown.
- Files: of part 8 `features/proposals/proposal-list.svelte`, `proposal-list-row.svelte`, `new-proposals.ts`, `proposals-panel.svelte`, `apply-without-live-dialog.svelte`, `fake-proposals.ts`, `features/design-preview/preview-proposals.svelte.ts` and `preview-change-review.svelte`, and the tests above.
- Decisions: D1 to D33, D32 and D33 new.
- Open questions: none.
