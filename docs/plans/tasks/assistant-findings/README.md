# assistant-findings Quick actions and findings (#194)

Task B7 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D32). After it the assistant offers the four things people ask first, a review of the schema comes as cards that can be applied one by one or together, and a suggestion says first what gets lost.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue assistant-findings part N from docs/plans/tasks/assistant-findings/README.md.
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
| Worktree | `worktrees/assistant-findings` | 2026-12-30 |
| Branch | `feat/assistant-findings` from `feat/proposals-panel` (local) at `35d7bbc6` | 2026-12-30 |
| Commits | `<type>:[#194] summary` | 2026-12-30 |
| Pull request | none yet, see Local only below | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #194 (AI-04), with #192 (AI-02), #195 (AI-05) and #196 (AI-06); part sub-issues #1459 to #1464 (label `part`) | 2026-12-30 |
| Criteria | AI-02.1 to AI-02.3, AI-04.1 to AI-04.6, AI-05.2, AI-05.3 and AI-06.7 (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/assistant-findings`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#194] merge develop into feat/assistant-findings"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/assistant-findings/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The panel, its state and its storage are `assistant-panel`'s, the tools and what is sent `assistant-server`'s: `docs/plans/archive/` has their plans, with what they left for this task in Handoff. Extend them; copy nothing.
- A card applies through the review's way (`ChangeReviewState` and the core's digest): what is applied is what the card listed, or nothing.
- The static build, `/draw`, shared views and embeds hold nothing of it.
- Whatever the provider wrote is text: DS-10.1's Markdown without links, no `{@html}`, and nothing of it is a command.
- The preview (`/d/online-shop?show=assistant`) gets each look first, from the same components (CV-19).
- Tests use the fake provider inside of the test; none needs the network or a key.
- A sentence for people is counted by the core and not taken from the model's words.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed, no pull request is opened and no workflow is started until the adviser writes here that it is over. This goes before every other line about pushing, pulling, pull requests and CI in this plan and its parts. A part commits locally, runs the local checks, ticks itself in Status, names in Handoff each test that has not run, and ends. The last part writes the pull request's description to `~/prefetch/dbtablesketch/assistant-findings/body.md`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-quick-actions.md` | opus | #1459 | The four actions in an empty chat and as commands, about the selected tables (AI-02) |
| 2 | `part-02-counts-for-a-review.md` | opus | #1460 | Naming styles and the current issues in the request of a review (AI-04.1) |
| 3 | `part-03-cards.md` | opus | #1461 | Cards with reason, tables and changes, and badges on the canvas (AI-04.2, AI-04.3, AI-04.6) |
| 4 | `part-04-apply-cards.md` | opus | #1462 | Apply on a card, Review selected, and cards that follow the diagram (AI-04.4, AI-04.5) |
| 5 | `part-05-what-gets-lost.md` | opus | #1463 | Losses first, and issues added and solved, in message, card and review (AI-05.2, AI-05.3) |
| 6 | `part-06-arrange-and-ready.md` | opus | #1464 | The layout card, keyboard and attacks over everything new, the pull request ready (AI-06.7) |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 Quick actions (2026-12-31, local only: its tests have not run)
- [x] Part 2 What can be counted (2026-12-31, local only: its tests have not run)
- [ ] Part 3 Findings as cards (begun 2026-12-31: the server's half, a change for each finding, is there; the cards are next)
- [ ] Part 4 Apply one, or several together
- [ ] Part 5 What gets lost, and new issues
- [ ] Part 6 Arrange tables, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/assistant-findings`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): findings are kept in the chat like a suggestion and are not issues (EX-12). Reason: AI-04.6 wants them stored nowhere else and seen by nobody else.
- D3 (2026-12-30, adviser): the badge of a finding is drawn by the layer of the discussion badges, with a mark of its own beside the number. Reason: a table has one place for badges, and image export and presentation leave that layer out already.
- D4 (2026-12-30, adviser): what gets lost is worked out by the core from the operations and the diagram as it is, as a list of its own in the answer of `patch.review`. Reason: a removed table takes its columns and relationships along, which no operation names.
- D5 (2026-12-30, adviser): "Already there" means that the change's `patch.review` lists nothing. Reason: it needs no comparison of its own.
- D6 (2026-12-31, part 1): the four are items of the AI button's menu too, after Ask the assistant. Reason: the owner wants every new AI feature to be found there (2026-12-30, AI-10.8).
- D7 (2026-12-31, part 1): the message of a quick action keeps the ids of the tables selected at the click (`aboutTableIds`), and the request names those, also after Ask again or when it came back into the field. Reason: it says "the 2 selected tables", whatever is selected later.
- D8 (2026-12-31, part 1): an action that waits for Continue is shown in the notice and dropped when the tab is left. Reason: nobody sends something they chose long ago.
- D9 (2026-12-31, part 2): the question has a field `is_review`, which the browser sends for the message of Review schema (also after Ask again, or when it waited in the field or came back into it). A review asked for in the person's own words, and Continue, have no counts. Reason: AI-04.1 wants them in a review's request only, and the server cannot tell from words.
- D10 (2026-12-31, part 2): the list of issues has a bound of its own, 12,000 characters, beside the schema's 48,000. Reason: a schema near its bound would leave no room for any issue. The issues of the selected tables come first, whole ones only, with the number of the others.
- D11 (2026-12-31, part 2): one lower-case word counts as a kind of its own (`one_word`), and `userId` and `UserID` count as `<table>_id` like `user_id`. Reason: `users` says nothing about snake or camel case, and a schema in camel case is as regular as one in snake case.

## Handoff

- Done: parts 1 and 2. Part 2: the core counts the naming styles (`count_naming_styles` in `naming_styles.rs`: tables, columns, foreign keys, and what foreign keys are named after, each with up to three examples), and the request of a review has these counts and the current issues between marks of AI-06.4, behind the diagram and the selection (`review_facts.rs`, `review_part` in `question.rs`). The instructions say how to use them. In the AI menu an action that cannot run is reached with the arrow keys and says why; Enter does nothing.
- Changed from part 1: `sendText` is `sendQuickMessage`, and `prepareQuickMessage` puts a whole message into the empty field while it cannot be sent. Before, one that waited there lost its tables; now it keeps them and that it is a review.
- Checks: `cargo check`, `cargo clippy` (with the four test files this part wrote or changed), `cargo fmt --check`, format and lint pass. Types pass but for the five imports of `src/lib/core/wasm-modules/`, which is ignored by git and was not built in this worktree. Nothing was looked at in a browser, no size was measured.
- Not run yet (no CI). From part 2: new `crates/dbtablesketch-core/tests/naming_styles.rs` and `crates/dbtablesketch-server/tests/assistant_reviews.rs` (AI-04.1; the golden counts and `library-review.txt` were written by hand, not taken from a run); changed `assistant_privacy.rs`, `assistant_requests.rs`, `assistant-client.test.ts`, `assistant-chat-state.svelte.test.ts`, `quick-actions.test.ts` and `tests/server/assistant-quick-actions.spec.ts` (the AI menu by keyboard, the review's request). The rule `id_column_without_relationship` takes its table names from `naming_styles.rs` now, so `validation_issue_fixtures.rs` covers a changed line. From part 1: `editor-assistant.svelte.test.ts`, `command-palette-entries.test.ts`, `assistant-panel.spec.ts`, `assistant-preview.spec.ts`, `design-parity-assistant.spec.ts`, and the size of the panel (`assistantPanelGzipBytes`, 45,000). Also none of parts 6 to 8 of `proposals-panel`, on which this branch stands.
- Checked by the adviser on the commit `07ed1fae` read against AI-04.1, nothing found; no test of it has run.
- Left: parts 3 to 6.
- For part 3: the instructions now tell the model to report an issue the app shows already only when it has more to say about it. Findings come through `report_findings` (`findings.rs`: title, reason, table ids, unknown names), without changes so far. An issue does not always name its table: `optional_mismatch` has only the relationship and its columns.
- Decisions: D1 to D11.
- Files: `crates/dbtablesketch-core/src/naming_styles.rs`, `packages/core-protocol/fixtures/naming-styles/` (its README says how each name counts), `crates/dbtablesketch-server/src/features/assistant/` (`review_facts.rs`, `question.rs`, `dto.rs`, `instructions.md`), `apps/web/src/lib/features/assistant/` (`quick-action-texts.ts`, `assistant-chat.ts`, `assistant-chat-state.svelte.ts`), `apps/web/src/lib/server-api/assistant-client.ts`, `apps/web/src/lib/features/shell/ai-menu.svelte`, `docs/plans/13-assistant-answers.md`.
- Open questions: none.
