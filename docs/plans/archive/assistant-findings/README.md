# assistant-findings Quick actions and findings (#194)

Task B7 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D32). After it the assistant offers the four things people ask first, a review of the schema comes as cards that can be applied one by one or together, and a suggestion says first what gets lost.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue assistant-findings part N from docs/plans/archive/assistant-findings/README.md.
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
| Pull request | #1490, a draft since 2026-12-31 | 2026-12-31 |
| CI | every part | 2026-12-30 |
| Issues | #194 (AI-04), with #192 (AI-02), #195 (AI-05) and #196 (AI-06); part sub-issues #1459 to #1464 and #1489 (label `part`) | 2026-12-30 |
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
- **No checks on the laptop** (owner, 2026-12-31): no tests, no lint, no type checks, no `cargo check`, `clippy` or `cargo fmt --check`, and no whole builds; only `prettier --write` on the changed files. CI does all of it. This goes before every other line about local checks and measuring in this plan and its parts, and `Local only for now` is over: push, and read the check runs.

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
| 7 | `part-07-smaller-and-ready.md` | opus | #1489 | The panel within its budget, every test of the plan run, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 Quick actions (2026-12-31, local only: its tests have not run)
- [x] Part 2 What can be counted (2026-12-31, local only: its tests have not run)
- [x] Part 3 Findings as cards (2026-12-31, local only: its tests have not run, and nobody has looked at it in a browser)
- [x] Part 4 Apply one, or several together (2026-12-31, local only: its tests have not run, and nobody has looked at it in a browser)
- [x] Part 5 What gets lost, and new issues (2026-12-31, local only: its tests have not run, and nobody has looked at it in a browser)
- [x] Part 6 Arrange tables, and ready (2026-12-31, local only: its tests have not run, nobody has looked at it in a browser, and there is no pull request yet)
- [x] Part 7 A smaller panel, every test run, and ready (2026-12-31, #1490 merged; all 68 checks passed on `0f157c5d`)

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
- D12 (2026-12-31, part 3): a finding is named by its answer and its place in it (`FindingPlace`), and has no id. Reason: an answer only gets more findings, at the end, and Ask again makes another answer, so the place says all, also for chats stored before.
- D13 (2026-12-31, part 3): the change of a finding that names an unknown table is not tried and not sent. Reason: AI-04.3 lets nobody apply it, whatever it does.
- D14 (2026-12-31, part 3): the badges of findings are there once the AI tab was shown on this page, so after a reload not before. Reason: the chat is read with the panel, and AI-01.7 loads nothing of it earlier.
- D15 (2026-12-31, part 3): Show discussion badges (DS-08) does not hide the badges of findings. Reason: they are no discussions, and Dismiss takes them away.
- D16 (2026-12-31, part 3): every card is folded to its title at first, and its change is asked of the core each time it is opened. Reason: thirty findings stay readable, and no review runs for a card nobody looks at.
- D17 (2026-12-31, part 3): the pixel comparison is `tests/server/design-parity-assistant-findings.spec.ts`, not in `tests/e2e`. Reason: the static build of those tests has no assistant.
- D18 (2026-12-31, part 4): D5 holds for changed values only. What adds or deletes something does not run a second time, so an operation that fails since its own object is there (`conflict`) or gone (`not_found`) counts as done, and the rest is asked for again (`change-is-there.ts`). A change of which only a part is there does not fit. Reason: the core refuses an id that the diagram has.
- D19 (2026-12-31, part 4): in place of D16's second half every open finding with a change is checked while the panel is shown, folded ones too, but only an open card has its changes listed. Reason: AI-04.5 marks the cards, and Review selected needs to know which ones can be applied.
- D20 (2026-12-31, part 4): the next round of checks begins a second after the last one ended, or as long after it as it took. Reason: the core's worker is the person's too.
- D21 (2026-12-31, part 4): findings go together when they run in the order of their cards and in the reverse one, and no two give a field two values or make the same table, column, index, enum or relationship. Reason: a later card would else take an earlier one's change away unseen.
- D22 (2026-12-31, part 4): a finding that is done has no badge, and Apply waits until all rows of a long list were shown. Reason: AI-04.2 has badges for open findings, and nobody applies what they did not see.
- D23 (2026-12-31, part 5): in place of D4's list of its own, what gets lost is read from `removed` in the answer of `patch.review`. Reason: that list has the columns and relationships of a removed table already and leaves out what is only renamed, so the core stays as it is, with no more bytes and no more time for each check.
- D24 (2026-12-31, part 5): a list of names has 20 of each kind at first and the whole count. Show all names shows the others in the review and on a card, whose Apply waits for it as in D22; the message only counts them, since it has no Apply. Reason: a removed table's columns are in no other row.
- D25 (2026-12-31, part 5): losses and issues are gone from a message once its changes are applied, and are back after Undo. Reason: they are about what would happen.
- D26 (2026-12-31, part 6): the core had no request for some tables only: `layout.auto` refused `{ ids }`. The Rust core takes it now, for tables and for groups as their tables, with the code that places what a patch adds (`editing/link_layout.rs`). The TypeScript core still refuses it, as it has no `patch.review` either. Reason: the contract had the scope already, and the interface computes no places.
- D27 (2026-12-31, part 6): the named tables are one block. It stays where its tables began when nothing else is there, else it goes beside what it is linked to, as an import does (CV-06). Locked tables and all notes stay, and only the lines of moved tables become automatic. Reason: nothing may lie on what stays, and nobody wants a tidy group to jump away.
- D28 (2026-12-31, part 6): the card has no state of its own. After the click it says what came of it and Arrange can be clicked again; whether it was arranged is not stored. Reason: a table that was moved by hand later has no "done", and the undo is the editor's.
- D29 (2026-12-31, part 7): the cards of an answer are one module (`answer-cards.ts`), loaded with the first answer that has any; a kept chat with cards waits for it before the panel is drawn, and a failure is said in the answer with Try again. Reason: a chat in words needs none of it, and nothing may jump.
- D30 (2026-12-31, part 7): the review of suggestions and the check of findings together are loaded at their first use, and what reads a message's text no longer brings the words and the field of the discussions along. Reason: the budget stays at 45,000 bytes.
- D31 (2026-12-31, part 7): `coreGzipBytes` goes from 488,000 to 491,000, 488,580 measured in CI. Reason: arranging only some tables (D26) uses the code that places imports already, and the owner lets a budget rise for a feature (2026-12-24).

## Handoff

- **Part 7 is under way**, pull request #1490, with `develop` at `c3f043e9` (#1431) merged in. The first run, on `c683a062`, failed in `js` (`core.wasm`, D31) and in 15 tests of the server e2e shards 1 and 5. The cards' titles were `h3` below an `h1` and are `h2` now. The preview drops the id of an index of one column, so the made-up finding has one of two. The rest were mistakes of the tests: a click on a button that is marked as disabled, `.svelte-flow__node` in the preview, a review too high to show a table at first, and the canvas behind the round corners of the AI menu.
- The second run, on `df04caaa` (52939223265), had two jobs that failed, server e2e shards 1 and 5; all else passed, `js` with the sizes, `performance` and CodeQL among it. Mended in `096cfd49`, tests only, and **not run yet**: the second review of the attack texts steps to its first change like the first one; what is around the AI menu is hidden by opacity, since `visibility` left the same pixels at its corner (why was not proven); the routes of `assistant-cards-loading.spec.ts` end with each test, which was flaky.
- **Paused by the owner on 2026-12-31**, after the push of `92916182`, which has `develop` with #1487 merged in. Nobody waits for its checks.
- Left: read the check runs of `92916182`. When all have passed, `gh pr ready 1490` at once with no further commit, and tick part 7 in Status. Else mend what failed in one push. If the AI menu still differs, look at `the-AI-menu-*-difference.png` in the artifact `playwright-results-server-e2e-4`.
- **The panel: 54,038 bytes gzip before, 44,448 after, of 45,000, also in CI. Its budget was not changed; the one of `core.wasm` was (D31).** Measured on a local build before the owner ended those, with the WASM modules of `canvas-threads`. The other sizes fit too: Discussions panel 46,781 of 51,000, Proposals panel 17,114 of 18,000, first load 180,807 of 190,000, total 1,128,988 of 1,160,000, `core.wasm` 486,435 there and 488,580 in CI, `live-core.wasm` 567,491 of 600,000.
- What was in the panel before, gzip: the Markdown parser 21,395 (needed for every message, and there before this plan), the panel with every card 13,669, the chat with the review of suggestions 8,570, the texts 3,533, checks and findings together 1,959, the chat's storage 1,516, words of discussions 1,430, `change-losses` 1,026, `mention-text` 940. The parser and the storage are as they were; the others are smaller, or gone from the panel.
- Files of part 7, in `apps/web/src/lib`: new `features/assistant/answer-cards.ts`, `answer-cards-loading.svelte.ts`, `suggestion-review-loading.ts`, `without-places.ts`, `features/discussions/message-text/stored-mentions.ts`, `i18n/answer-card-messages.ts`, `i18n/message-text-messages.ts`; changed `assistant-message.svelte`, `assistant-panel.svelte`, `open-assistant.ts`, `assistant-chat-state.svelte.ts`. New test `apps/web/tests/server/assistant-cards-loading.spec.ts`; `assistant-chat-state.svelte.test.ts` waits for the import (`vi.dynamicImportSettled`). None of it has run.
- Checks (part 7): `prettier --check`, `eslint .` and the root's types passed on this code. The types of `apps/web` passed before `assistant-cards-loading.spec.ts` was added and were not checked since. All else ran in CI on `c683a062` and passed; what was mended since has not run. `src/lib/core/wasm-modules/` in this worktree is a copy from `canvas-threads`, ignored by git.
- Done: parts 1 to 6, and steps 1 to 3 of part 7. Part 6: the card Arrange tables (AI-06.7, `arrange-card.svelte`), keyboard and axe over everything new, attack texts in findings, losses, badges and the new card, the docs. The preview has it as `?show=assistant-arrange` and `?show=assistant-arrange-all`.
- Checked by the adviser on the commit `0d26961f` (part 6), read against AI-06.7: nothing was found. A name the diagram does not have is refused by the server, so a card without any name always means the whole diagram. No test of it has run.
- Nothing here is "ready" before every check has passed. Nobody has looked at any of it in a browser by hand. The speed tests passed in CI.
- Files: part 6: `apps/web/src/lib/features/assistant/arrange-card.svelte`, `CoreSession.layOutDiagram`, `apps/web/src/lib/features/design-preview/preview-change-trials.ts` (`arrange`), `crates/dbtablesketch-core/src/tools/layout_auto.rs`, `src/tools/auto_layout.rs`, `src/editing/link_layout.rs`, `src/import/import_placement.rs`.
- Decisions: D1 to D31.
- Open questions: none.

### Which test proves which criterion

All of them ran in CI on `c683a062`; Handoff says what failed.

| Criterion | Tests |
|---|---|
| AI-02.1, AI-02.2, AI-02.3 | `assistant-quick-actions.spec.ts`, `quick-actions.test.ts`, `command-palette-entries.test.ts`, `assistant-findings-keyboard.spec.ts` |
| AI-04.1 | `naming_styles.rs` (golden counts), `assistant_reviews.rs` (the request) |
| AI-04.2 | `assistant-findings.spec.ts`, `design-parity-assistant-findings.spec.ts`, `assistant-findings-attacks.spec.ts` |
| AI-04.3 | `assistant_findings.rs`, `assistant-findings.spec.ts` |
| AI-04.4 | `assistant-apply-findings.spec.ts`, `findings-together.test.ts`, `assistant-findings-keyboard.spec.ts` |
| AI-04.5 | `assistant-apply-findings.spec.ts` (two people), `change-is-there.test.ts`, `finding-checks.svelte.test.ts`, `finding-checks-speed.spec.ts` |
| AI-04.6 | `assistant-findings.spec.ts`, `chat-keeping.svelte.test.ts` |
| AI-05.2, AI-05.3 | `assistant-losses.spec.ts`, `patch_review_apply.rs`, `reviewed-changes.test.ts` |
| AI-06.7 | `assistant-arrange.spec.ts`, `auto_layout_some_tables.rs`, `design-parity-assistant-arrange.spec.ts`; that a model names no coordinates is `assistant_tools.rs` of `assistant-server` |

### Every test of the plan that has not run

- `crates/dbtablesketch-core`: new `tests/naming_styles.rs` (with `packages/core-protocol/fixtures/naming-styles/`, whose counts were written by hand) and `tests/auto_layout_some_tables.rs`; changed `tests/patch_review_apply.rs`, `src/tools/tests.rs`, `packages/core-protocol/conformance/checks/layout-checks.ts` with its name in `dbtablesketch-core-harness/passing-checks.txt`. D26 also changed code under `tests/auto_layout_fixtures.rs`, `import_placement_tests.rs`, `link_patch_tests.rs` and every review of a patch that adds tables. Also `validation_issue_fixtures.rs`, from part 2.
- `packages/core-protocol/src/generated/LayoutAutoPayload.ts` was changed by hand, only its comment: the check of generated types reads it.
- `crates/dbtablesketch-server/tests`: new `assistant_findings.rs`, `assistant_reviews.rs` (with `library-review.txt`, by hand); changed `assistant_privacy.rs`, `assistant_requests.rs`.
- `apps/web/src/lib`, new: `change-is-there`, `finding-badges`, `finding-checks.svelte`, `findings-together`, `quick-actions`. Changed: `assistant-chat-state.svelte`, `chat-keeping.svelte`, `editor-assistant.svelte`, `suggestion-review`, `command-palette-entries`, `discussed-boxes`, `change-review-state.svelte`, `reviewed-changes`, `badge-places`, `assistant-client`, `assistant-chats` (each `.test.ts`).
- `apps/web/tests/server`, new: `assistant-quick-actions`, `assistant-findings`, `assistant-apply-findings`, `assistant-losses`, `assistant-arrange`, `assistant-findings-keyboard`, `assistant-findings-attacks`, `assistant-cards-loading`, `design-parity-assistant-findings`, `design-parity-assistant-arrange`. Changed: `assistant-keyboard`, `assistant-panel`, `assistant-preview`, `design-parity-assistant` (each `.spec.ts`), with the helpers in `assistant-steps.ts`. These cover code the plan changed: `change-review*`, `design-parity-proposal-review`, `discussions-badges*`, `discussions-attaching`.
- `apps/web/tests/performance`: new `finding-checks-speed.spec.ts` (30 findings on 2,000 tables).
- Also none of parts 6 to 8 of `proposals-panel`, on which this branch stands.

### For the tasks after this one

- `own-ai-key`: `AssistantPanel` takes `groups` beside `tables`, and `EditorAssistantPorts` has `arrange`. The provider, the consent and the field below the messages are as `assistant-panel` left them, but for a quick action that waits for Continue (`opening.waitingAction`, the consent's `waitingMessage`). A question has `is_review`.
- `canvas-threads`: the layer of the discussion badges also draws the badges of findings (`findingCounts`, `onOpenFindings` on the canvas), so a table can have both, side by side with a mark of its own for findings. It is mounted when either is there, Show discussion badges hides only the discussions', and image export and presentation leave the whole layer out.
