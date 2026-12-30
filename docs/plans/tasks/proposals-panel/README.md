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
- [ ] Part 5 Apply, and its undo
- [ ] Part 6 Without a live connection, and the version
- [ ] Part 7 Large diagrams
- [ ] Part 8 Keyboard, attacks, the whole way, and ready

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

## Handoff

- Done: parts 1 to 4. A proposal opens in the editor's review: from Review changes at its head in the panel, and at once from a link. `ProposalsState.review` reads the patch and calls `reviewProposal` (`proposal-review.ts`), which gives `ChangeReviewState.show` its request; `endReview` closes it when the proposal is deleted, another one is opened or another account signs in.
- New in every review, Take to your AI and the assistant too: Hide unchanged (PR-03.3), "Edited since" (PR-05.3) and the sample rows of a new table (D5). `docs/plans/11-ui-architecture.md`, Review of changes, says what the request takes now.
- A proposal that does not fit shows the diagram as it is with the list of `first_changes` (`meant-changes.ts`), and says "Add column discount: the table orders was deleted." It fits again by itself.
- The design preview reviews its made-up proposals (`preview-proposal-changes.ts`): one is edited since, one does not fit, one changes nothing any more.
- Checked here: format, lint of the changed files, types (only the five errors about the WASM modules, which are not built in this worktree), and the sizes of both builds with CI's modules: the panel 13,765 bytes (D18), the static build within its budgets and without a trace of the panel. All of that was before `develop` was merged in: the types of the merged code were not checked here, since the laptop ran out of memory, so read `js` first. CI on this part's commit is still open.
- Not run yet, CI runs them: `proposal-review.test.ts` (new), `proposals-state.svelte.test.ts`, `editor-proposals.svelte.test.ts`, `reviewed-changes.test.ts`, `change-review-state.svelte.test.ts`; `server/proposal-review.spec.ts` and `server/design-parity-proposal-review.spec.ts` (new), `server/proposal-link.spec.ts`, `server/proposals-preview.spec.ts`; and, since the review has a new checkbox, `change-review*.spec.ts`, `design-parity-change-review.spec.ts` and `take-to-ai*.spec.ts`.
- CI of part 3 (`b958c78b`): every job has ended, and what failed is mended in this part's commits. All of it was in tests but the first:
  - `js`: the static preview of a test build had the panel's texts, since `load-preview-proposals.ts` asked for `DEV`, which is true there. It asks for `MODE` now, as the assistant's does.
  - `e2e (app 5/6)`: `proposals-static.spec.ts` reloaded a diagram that nobody had saved.
  - `server e2e (4/5)`: `sendProposal` read the id beside `data` and not in it, so every test that used the id asked for "undefined" (three of `proposal-link.spec.ts`, two of `proposals-panel.spec.ts`).
  - `server e2e (2/5)`: `design-parity-assistant.spec.ts` compared the AI tab, which the fifth tab moved by a part of a pixel (44 of 600 pixels). The test hides the other tabs for this one picture. This is the only change to a test of the assistant. An answer that differed by 1 of 226,156 pixels in one run is mended by #1422.
- The pictures `proposals-outdated` and `proposals-ended` were looked at in the light theme, and are as they should be.
- Look at in CI first: the pictures `proposal-review-*` are new, and nobody has looked at them; the canvas builds that hide objects (`canvas-view.svelte`) run in every canvas, with nothing hidden.
- `origin/develop` is merged in, with #1422 (steadied tests, AI-03.4 among them) and `mcp-setup-and-reference` (#1420).
- For part 5:
  - Apply works in its simplest form: `ProposalsState.#apply` sends the digest with a new `batchId`, reads the proposal again and gives a refusal to the review as its reason. **Missing**: `live.expect_own`, so the change comes in as somebody else's and is no undo step here; what others are told; Reopen after the undo.
  - 409 `review_outdated` says the server's words where Apply is off, but `ChangeReviewState.apply` does not look again after it, as it does after the core's `conflict`: an error of `applyReviewed` has no type for that yet. After any failure Apply stays off, with the reason, until the diagram changes or the review is opened anew: a lost connection should let the person try again.
  - `onApplied` gets null as the undo step when `applyReviewed` is used. The words "Apply proposal <title>" are `proposalMessages.undoLabel`, given with the request and not used by the server's way.
  - The test of PR-02.2 with two people has sent, declined, reopened and deleted. **Applied is missing**: `applyChanges` of `e2e/change-review-pages.ts` does it now.
- For part 7: `reviewedChanges` works `unchangedIds` out only when Hide unchanged is on. The review of a misfit reads the whole diagram once more for its names.
- For part 8: the changelog and the row of the comparison are not written yet. Hide unchanged and "Edited since" are in the other reviews too, which the changelog can say. The preview has the Proposals tab only at `?show=proposals...`, and no View > Proposals.
- For the owner's look, from part 1: in the dark theme the chosen one of Open and Closed hardly stands out, as in the Discussions panel.
- Known limits: with more than 50 open ones, the number does not know when those on pages that were not read expire, and the next answer of any list corrects it. When the number alone cannot be read, nothing says so. A proposal that expires while its review is open keeps Apply until something is read again; the server refuses it then. In the list of what was meant, a change that names other objects is left out when its own object is gone.
- Checked by the adviser on the commits, Status and Handoff of part 4 (`b7bfc97c`), 2026-12-30; its CI was still open, and its diff is reviewed while part 5 runs: what is found comes as a message. D14 is accepted.
- Left: parts 5 to 8.
- Decisions: D1 to D18, D14 to D18 new.
- Files: those named above, `proposal-decisions.svelte`, `proposal-review-head.svelte`, `preview-proposal-review.ts`; `sendProposal` takes operations, and `reviewOpenedProposal` is new in `tests/server/proposal-steps.ts`.
- Open questions: none.
