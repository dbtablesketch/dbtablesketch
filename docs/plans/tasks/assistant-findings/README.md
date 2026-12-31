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
- [x] Part 3 Findings as cards (2026-12-31, local only: its tests have not run, and nobody has looked at it in a browser)
- [x] Part 4 Apply one, or several together (2026-12-31, local only: its tests have not run, and nobody has looked at it in a browser)
- [x] Part 5 What gets lost, and new issues (2026-12-31, local only: its tests have not run, and nobody has looked at it in a browser)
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

## Handoff

- Done: parts 1 to 5. Part 5 has no Rust but two tests: "These would be lost" (`change-losses.svelte`) stands above the counts in the message, above the rows on a card and above the list in the review, so in proposals, Take to your AI and the agent's tools too. The message also has "Adds 2 issues" and "Solves 1 issue" with their texts (`suggestion.effects`, which a chat stored before does not have); the card and the review had them as rows already.
- From part 4: an open card has Apply, which hands what it lists to `ChangeReviewState.applyListed`: the core compares the digest, so that is applied or nothing, and after another change the card lists anew and says so. Each finding with a change has a checkbox, and Review selected under the cards opens one review of all selected ones, one undo step. Two that do not go together are both named, and no review opens.
- The cards follow the diagram through `FindingChecks` (`finding-checks.svelte.ts`), which the panel starts and stops: each finding is `open`, `done` or `unfit` with the reason, shown beside the title too. The state is worked out and never stored, so an undo, a reload and another tab need nothing of their own. The listed rows are in the check (`check.listed`); `readFindingChanges` and the port `listChanges` are gone.
- The preview does the same with the same classes; `preview-change-trials.ts` keeps one core for its checks.
- Checks (part 5): format, lint and `cargo fmt --check` pass, and `patch_review_apply.rs` compiles (`cargo check`); no clippy, since no Rust outside of that test changed. Types pass but for the five imports of `src/lib/core/wasm-modules/`, which was not built in this worktree. **Nothing was looked at in a browser and no size or speed was measured**: the panel's budget (`assistantPanelGzipBytes`, 45,000) and the first load have to be read first when CI is back.
- Not run yet (no CI). From part 5: new `tests/server/assistant-losses.spec.ts` (AI-05.2, AI-05.3); changed `reviewed-changes.test.ts` (AI-05.2, AI-05.3) and `crates/dbtablesketch-core/tests/patch_review_apply.rs` (AI-05.3, AI-05.2). The specs of the review and its pictures (`change-review*.spec.ts`, `design-parity-change-review.spec.ts`, `design-parity-proposal-review.spec.ts`, `assistant-preview.spec.ts`, `assistant-keyboard.spec.ts`) cover what it changed. From part 4: new `change-is-there.test.ts`, `findings-together.test.ts`, `finding-checks.svelte.test.ts`, `tests/server/assistant-apply-findings.spec.ts` (AI-04.4, AI-04.5 with two people), `tests/performance/finding-checks-speed.spec.ts` (30 findings on 2,000 tables); changed `change-review-state.svelte.test.ts`, `assistant-chat-state.svelte.test.ts`, `chat-keeping.svelte.test.ts`, `editor-assistant.svelte.test.ts`, `finding-badges.test.ts`, `suggestion-review.test.ts`, `design-parity-assistant-findings.spec.ts`. From part 3: `crates/dbtablesketch-server/tests/assistant_findings.rs` (AI-04.3), `tests/server/assistant-findings.spec.ts` (AI-04.2, AI-04.3, AI-04.6), `assistant-client.test.ts`, `assistant-chats.test.ts`, `badge-places.test.ts`, `discussed-boxes.test.ts`, `assistant-preview.spec.ts`; the specs of discussion badges (`discussions-badges*.spec.ts`, `discussions-attaching.spec.ts`) and of the review's list (`change-review*.spec.ts`) cover code it changed. From part 2: `naming_styles.rs`, `assistant_reviews.rs` (AI-04.1; the golden counts and `library-review.txt` were written by hand), `assistant_privacy.rs`, `assistant_requests.rs`, `quick-actions.test.ts`, `assistant-quick-actions.spec.ts`, `validation_issue_fixtures.rs`. From part 1: `command-palette-entries.test.ts`, `assistant-panel.spec.ts`, `design-parity-assistant.spec.ts`. Also none of parts 6 to 8 of `proposals-panel`, on which this branch stands.
- Checked by the adviser on the commit `1b446222` (part 5) read against AI-05.2 and AI-05.3, nothing found; no test of it has run.
- Left: part 6.
- For part 6: the losses take the focus after Show all names, and in the review they are a region of their own that Tab reaches and that scrolls; the attacks should have a table whose name is markup, since its name is in the losses, as text. The card is a group that takes the focus after Apply, and Review selected is `aria-disabled` and never `disabled`, since the review gives the focus back to it. Titles of findings are in the notices, as text.
- Decisions: D1 to D25.
- Files: part 5: `apps/web/src/lib/features/change-review/` (`change-effects.ts`, `change-losses.svelte`, `names-at-once.ts`, `reviewed-changes.ts`, `change-review.svelte`), `apps/web/src/lib/features/assistant/` (`suggestion-line.svelte`, `finding-card.svelte`, `suggestion-review.ts`, `fake-chats.ts`), `apps/web/src/lib/i18n/change-loss-messages.ts`.
- Files of the parts before: `apps/web/src/lib/features/assistant/` (`finding-checks.svelte.ts`, `change-is-there.ts`, `findings-together.ts`, `finding-card.svelte`, `finding-list.svelte`, `finding-changes.svelte`, `finding-badges.ts`, `suggestion-review.ts`, `assistant-chat-state.svelte.ts`, `assistant-panel.svelte`, `fake-chats.ts`), `apps/web/src/lib/features/change-review/change-review-state.svelte.ts` (`checkChanges`, `applyListed`), `apps/web/src/lib/features/design-preview/` (`preview-assistant-chat.svelte.ts`, `preview-change-trials.ts`); on the server `crates/dbtablesketch-server/src/features/assistant/` (`findings.rs`, `tools.rs`, `suggestion.rs`, `instructions.md`). The preview is `?show=assistant-findings` and `?show=assistant-many-findings`.
- Open questions: none.
