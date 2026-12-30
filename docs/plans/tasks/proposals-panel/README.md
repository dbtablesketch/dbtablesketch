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
- [ ] Part 2 Requests and state
- [ ] Part 3 In the editor
- [ ] Part 4 A proposal on the canvas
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

## Handoff

- Done: part 1. The panel and the head of one proposal in the design preview: `/d/online-shop?show=proposals`, and `proposals-` with `can-comment`, `view-only`, `empty`, `loading`, `failed`, `gone`, `refused`, `many` and `attacks` (`fake-proposals.ts`), in a build for a server and in development.
- Checked here: format, lint and types (the five errors left are the WASM modules, `src/lib/core/wasm-modules/`, which are not built in this worktree). Not run yet, CI runs them: `proposals-preview.spec.ts` and `design-parity-proposals.spec.ts` in `apps/web/tests/server/`, `proposal-time.test.ts`, `proposal-rights.test.ts` and `no-html-from-text.test.ts` in the feature folder. CI on this part's commit is still open. The commit before it (`56f5540a`) had only the CodeQL checks, still queued.
- For the owner's look: the pictures of the list, each head, the decline dialog, a small window and a phone, in both themes, are in CI's server-e2e artifacts for a day. Nobody has looked at them yet.
- For part 2:
  - `ProposalsPanelState` in `proposal.ts` is what the panel needs; `ProposalsState` implements it, as `PreviewProposals` (`design-preview/preview-proposals.svelte.ts`) does. `Proposal` has the fields the panel shows; `counts`, `applied_revision` and `applied_version_id` of the server's answer are not in it yet.
  - `decline`, `reopen` and `delete` answer why it was not done, in words, or null. A 409 `proposal_closed` can change the opened proposal and answer the words of who was faster. After `delete` the state goes to the list.
  - `hasNone` chooses between "No proposals yet." and "No open proposals.": the open list's answer does not say whether closed ones exist, so an empty one needs a look at the closed list.
  - `proposal-rights.ts` and its test are there already, since the head has its buttons by level.
  - The panel itself works out that a proposal expired (`proposalStateAt`) and leaves it out of Open; the number on the tab is the state's, and the preview's does not follow it.
- For part 3: the words of the tab are in `i18n/proposal-command-messages.ts`, apart from the panel's. `RightPanelTab` has `proposals`, and `load-preview-proposals.ts` is the pattern for the loader. Nothing checks the static build for the panel's texts yet.
- For part 4: `proposal-head.svelte` takes callbacks and holds no question, so the review can show it; `decide-proposal-dialog.svelte` is the question for Decline and Delete.
- Checked by the adviser on the commit, read line by line; its tests and its pictures were still open in CI
- Left: parts 2 to 8.
- Decisions: D1 to D8, D6 to D8 new.
- Files: `apps/web/src/lib/features/proposals/` (the files of the Code section, and `proposal-rights.ts`, `proposal-sender.svelte`, `proposal-state-line.svelte`, `decide-proposal-dialog.svelte`), `i18n/proposal-messages.ts`, `i18n/proposal-command-messages.ts`, `design-preview/preview-proposals.svelte.ts`, `design-preview/load-preview-proposals.ts`, `design-preview/preview-editor.svelte`, `shell/right-panel.svelte`, `state/layout-state.svelte.ts`, `docs/plans/11-ui-architecture.md`, and `proposal-steps.ts` beside the two specs.
- Open questions: none.
