# assistant-panel The assistant's panel (#191)

Task B5 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D32). After it a person who may edit a diagram asks the assistant in a panel beside it, sees what it suggests on the canvas, and applies it as one undo step. The quick actions, the cards of findings and what gets lost are the task `assistant-findings`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue assistant-panel part N from docs/plans/tasks/assistant-panel/README.md.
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
| Worktree | `worktrees/assistant-panel` | 2026-12-30 |
| Branch | `feat/assistant-panel` from `origin/develop` at `1ad0b832`; each part pulls it first | 2026-12-30 |
| Commits | `<type>:[#191] summary` | 2026-12-30 |
| Pull request | #1400 (draft; part 10 marks it ready) | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #191 (AI-01), with #193 (AI-03), #196 (AI-06), #197 (AI-07) and #199 (AI-09); part sub-issues #1390 to #1399 (label `part`) | 2026-12-30 |
| Criteria | AI-01.1's page, AI-01.4 to AI-01.8, AI-03.1, AI-03.4, AI-06.6, AI-07.1 to AI-07.6, AI-09.1, AI-09.3 to AI-09.5; the panel's half of AI-03.3, AI-03.5, AI-03.6, AI-11.4 and AI-11.6, which are ticked with this task (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/assistant-panel`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#191] merge develop into feat/assistant-panel"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/assistant-panel/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The review is `ChangeReviewState` (`docs/plans/11-ui-architecture.md`, Review of changes). It is used as it is or extended, and never copied; Take to your AI, the browser's agent tools and proposals keep their tests as they are.
- The static build, `/draw`, shared views and embeds hold no file, no text and no entry of it: it comes in through a loader that is undefined there, as `discussionsInEditor` in `features/discussions/load-discussions-panel.ts` does.
- Whatever the provider or a person wrote is text: DS-10.1's Markdown without links, no `{@html}`, and nothing of it is a command.
- Nothing applies by itself. Apply stands in the review and nowhere else in this task.
- The preview (`/d/online-shop?show=assistant`) gets the panel first, and the editor renders the same components (CV-19). Nothing waits for the owner's look.
- The route, its events and the settings are `assistant-server`'s: `docs/plans/archive/assistant-server/README.md`, Handoff. What is wrong there is fixed there, with a Rust test. Browser tests on a server use its fake provider; no test needs the network or a key.
- Later each person can use a key of their own (D37, AI-13, the task `own-ai-key`). Build nothing of it, but keep whose provider answers, its host and its model in one place that the panel reads, and the consent under account and host in one function.
- Another task may run beside this one on the server (`/mcp`): leave `features/api/` and `features/mcp/` of the server alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-panel-in-the-preview.md` | opus | #1390 | The messages, the field, the consent and every state of an answer, from made-up chats (AI-01.6's and AI-01.7's look) |
| 2 | `part-02-settings-section.md` | opus | #1391 | Assistant on `/settings/instance`, and whether it is on told to the editor (AI-01.1's page, AI-01.4's switch) |
| 3 | `part-03-chat-state-and-stream.md` | opus | #1392 | The client of the route, its events, one chat with its answers (AI-07.5's and AI-11.4's half in the browser) |
| 4 | `part-04-in-the-editor.md` | opus | #1393 | The tab, the AI button's first item, the command, the consent, the rights (AI-01.4 to AI-01.7) |
| 5 | `part-05-suggestion-in-the-review.md` | opus | #1394 | The line of counts, View changes, Apply only what was seen (AI-07.1 to AI-07.3, AI-03.3's and AI-03.6's half) |
| 6 | `part-06-apply-undo-ask-again.md` | opus | #1395 | One undo step with the assistant's name, taken back from the message (AI-07.4, AI-07.6, AI-03.1) |
| 7 | `part-07-kept-in-the-browser.md` | opus | #1396 | Storage under account and diagram, `/new`, signing out, what is sent of a long chat (AI-09.1, AI-09.3 to AI-09.5) |
| 8 | `part-08-long-answers.md` | opus | #1397 | Counting while it runs, Continue, what is left today (AI-03.4, AI-03.5's and AI-11.6's half) |
| 9 | `part-09-names-and-attacks.md` | opus | #1398 | Names that locate a table, DS-10.2's texts in every place (AI-06.6, AI-01.8) |
| 10 | `part-10-whole-and-ready.md` | opus | #1399 | The panel without a mouse, a question that becomes tables, the texts, the pull request ready |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 The panel in the design preview (2026-12-30; CI on the commit still open)
- [x] Part 2 The admin's section in the app (2026-12-30; CI on the commit still open)
- [x] Part 3 The stream and the chat's state (2026-12-30; CI on the commit still open)
- [x] Part 4 In the editor (2026-12-30; CI on the commit still open)
- [ ] Part 5 A suggestion on the canvas
- [ ] Part 6 Apply, Undo all, Ask again
- [ ] Part 7 The chat is kept, and forgotten
- [ ] Part 8 Long answers and the day's limit
- [ ] Part 9 Table names, and texts that attack
- [ ] Part 10 Keyboard, the whole way, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/assistant-panel`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): the panel is a tab of the right panel, opened by the first item of the AI button's menu, a command and View. Reason: AI-01.7, and the owner wants AI to be easy to find (2026-12-30).
- D3 (2026-12-30, adviser): a suggestion is kept as the server gave it, with its ids, and the review reads it with `gives_ids: false`. Reason: the server gave the ids once (AI-03.2), and a second set would let one suggestion be applied twice as other tables.
- D4 (2026-12-30, adviser): the browser is the only place of a chat: the state writes it to the browser's database under account and diagram, and what is sent is made from that. Reason: D32, The chat.
- D5 (2026-12-30, adviser): the sentence about an answer's changes is counted by the core of the tab when the answer ended, and again when the panel is opened. Reason: AI-07.1 trusts no word of the model, and the diagram may have changed.
- D6 (2026-12-30, part 1): the preview's specs are in `apps/web/tests/server/` (`assistant-preview.spec.ts`, `design-parity-assistant.spec.ts`), not in `tests/e2e/` as the part file says. Reason: `tests/e2e/` runs on the static build, which has no panel (rule above), and `scripts/bundle-size.ts` fails a static build that has the Markdown parser. Discussions do the same.
- D7 (2026-12-30, part 1): the preview has the AI tab only with `?show=assistant` and the names that begin with it. Reason: the other previews and their comparisons with the editor keep their three tabs until the editor has the fourth.
- D8 (2026-12-30, part 1): the panel takes one object, `AssistantChat` (`assistant-chat.ts`), with what shows and what can be done. Reason: the preview's made-up chat and part 3's state both are one, and no component changes for it. The provider's host and model are its `provider`.
- D9 (2026-12-30, part 2): whether there is an assistant, its host and its model are `assistant` in `GET /api/auth/session`, for everybody signed in and only while it is on and works; no other setting is there, and nothing for who is signed out. Reason: a diagram that is not saved yet has no answer of its own to carry it, and its panel says "Save the diagram"; anybody with an account can have a diagram with edit; the consent needs the account's id beside the host; and with a key of one's own (AI-13) the answer differs by person. Whoever has only view or comment on the open diagram is told by the answer, and the editor shows them nothing (part 4).
- D10 (2026-12-30, part 2): the consent and the admin's section name everything a request holds: the messages of both, the diagram's name, description and database, its tables, relationships, enums, groups and notes with their comments, the selected tables, and with Continue the changes so far. Reason: AI-01.6's short list leaves out what AI-06.1 sends.
- D11 (2026-12-30, part 3): the event `part` has the operations of its part (`ops`, with the ids the model wrote). Reason: AI-07.5 offers the complete parts after Stop, and AI-11.4 after a lost connection, and the server sent operations only in `suggestion` at the end, which neither ever gets. D3 holds: such a suggestion gets its ids once, by the first `patch.review` in the browser (`needsIds`), and is kept with them.
- D12 (2026-12-30, part 3): a question right after Stop is held back until one second after it, and is sent once. `13-assistant-answers.md` said that the panel tries it once more, and says this now. Reason: the browser sends nothing again by itself, and the server has noticed by then (AI-07.5). The person sees "Writing..." meanwhile; when the server still says `assistant_answering`, the message is back with a sentence and Try again.
- D13 (2026-12-30, part 3): after a failure the message is back in the field, before what was typed since. A question of which nothing came leaves the chat; one with a text, a part, findings or a reason stays with its answer as `failed`. A Continue that fails puts nothing into the field: its button is there again. After an event `failed` only the server's `suggestion` counts, so who lost their level is offered no parts.
- D14 (2026-12-30, part 4): two commands, `assistant.ask` (the AI menu's first item and the palette; it opens the panel and puts the focus into it) and `view.assistant` (View and the palette; it shows and hides the panel). There is no key for it. Reason: an item of the AI menu that closes an open panel would surprise, and AI-01.7 asks for no key.
- D15 (2026-12-30, part 4): a command has `isOffered`, and while that is false `CommandRegistry.find` does not know it. Reason: AI-01.4 wants nothing to show, where `isAvailable` leaves a disabled item in the menus.
- D16 (2026-12-30, part 4): the panel has a budget of its own, `assistantPanelGzipBytes`, 38,000: 33,732 measured, plus about 10%, rounded up to the next kB, as for Discussions. Reason: AI-01.7 keeps its code out of what the editor loads.
- D17 (2026-12-30, part 4): when the level ends, or the editor is left, the answer that runs is dropped (`dropAnswer`): its text stays as not complete and no part is offered, where Stop offers the whole parts. Reason: D13, who lost their level is offered nothing, also once they have it again.
- D18 (2026-12-30, part 4): with autosave off a question does not save by itself. The person reads that their changes are not on the server yet. Reason: only Save saves then.

## Handoff

- Done: parts 1 to 4. Part 4 put the panel into the editor: the tab, the AI menu's first item, the commands, the consent kept in the browser, and all of it only for who may edit. The part before it had no whole CI run; what that run said is below.
- CI on part 3's commit `9b1b3471`, the first whole run since part 1: the Rust tests on SQLite and PostgreSQL, `js`, `performance` and every `server e2e` and `e2e` shard passed, so there was nothing to fix; only `acceptance` was still queued when part 4 was pushed. The consent with its longer list was looked at in both themes and is as it should be; it had no picture on the phone, which `design-parity-assistant.spec.ts` makes now (`assistant-consent-phone-*.png`, not looked at).
- Not run yet, since no test runs on the laptop: every test of part 4. Unit: `editor-assistant.svelte.test.ts`, `assistant-consent.test.ts`, and the new ones in `assistant-chat-state.svelte.test.ts`, `command-registry.test.ts`, `scripts/bundle-size.test.ts` and `scripts/design-preview-flag.test.ts`. Browser: `tests/server/assistant-panel.spec.ts`, `assistant-rights.spec.ts`, `assistant-off.spec.ts`, the comparison in `design-parity-assistant.spec.ts`, and `tests/e2e/assistant-static.spec.ts`.
- Checked here: `bun run check` with the WebAssembly modules from CI, a server build (the assistant's panel 33,732 bytes, Discussions 46,279 of 51,000) and a static build, which is within its budgets and has no text of the assistant.
- Checked by the adviser on the commit, how the assistant comes into the editor, the consent, D14 to D18 and the tests by name; CI on its head commit was still open
- Left: parts 5 to 10. The next part begins with the check runs of the head commit and fixes what failed.
- For part 5: `open-assistant.ts` gives the chat its ports, and `reviewChanges` answers null there, so no suggestion shows. What part 5 needs of the editor (the core, `changeReview`) comes in through `AssistantChatSurroundings`, which `diagram-editor.svelte` fills. `viewChanges` and `undoChanges` of `AssistantChatState` are empty.
- For part 5: `reviewChanges({ operations, needsIds })` is `patch.review` with `gives_ids: needsIds`; it gives the operations of the core's answer back with the counts, or null when they do not fit. The chat calls it once when an answer ended. It does not count again when the panel is opened (D5), and when it gives null the message shows no line at all: both are part 5's. `contentsOf(answerId)?.changes` has the operations for View changes.
- For parts 5 and 6, open until it is built and tested: while a Continue runs, the person can still open and apply the suggestion that was cut off. The new suggestion then has these changes once more, with other ids, and applying it makes the tables twice. The server was given `suggested_ops` before, so only the browser can know. Either the old suggestion cannot be applied while the answer that goes on from it is written (say why beside it), or what comes back is offered without what is applied already: decide, with two quick clicks and two tabs in mind.
- For parts 5 and 6: `suggestion-line.svelte` takes counts by kind and mark, and `undoProblem` turns Undo all off with a reason. Ask again is not drawn. In the preview Ctrl/Cmd+Z after Apply does not set the message to Undone. Continue sends no operations once the old suggestion is `applied`, so the state has to be set there.
- For part 7: the chat lives in `EditorAssistant.opened` with the account's id, and is gone when the editor is left; a typed message is lost with it, without a question. When another account signs in, the chat is hidden, and only the same person gets it back. The consent is in the browser's local storage under `dbtablesketch.assistant-consent.<account>.<host>` (`assistant-consent.ts`), and signing out leaves it.
- For part 7: the whole chat is sent, and the server takes the newest 60,000 characters. New chat, the mark where the assistant no longer sees the messages, and the line that a chat will not be kept are not drawn. What has to be kept is `messages` and `contentsOf` of each answer (operations, findings, layout).
- For part 8: the messages left are told only at the end of an answer (`ended`), not before the first question of a day; `assistant` in `GET /api/auth/session` is the place when the panel is to say it earlier. The limit ends by itself at midnight UTC. Each piece of text is put into the message as it comes, not once in a frame. After a Continue that failed with an empty field, the problem's Try again is off and Continue is the way.
- For part 9: links are off by `readMessageWithoutLinks`, and code is drawn by the snippet `inlineCode` of `message-text.svelte`. The editor's `findTableId` (`diagram-editor.svelte`) takes the name with its schema or alone, and the first table with it when several have the same; the preview compares the name alone. The reasons of what was left out show as plain text. `?show=assistant-attacks` has every attack text on both sides.
- For part 10: the focus goes to the field, to the consent's heading (not its button, so no key agrees by accident) or to the messages, when `assistant.ask` opens the panel. The changelog has no line on the panel yet.
- An editor that could not ask the server whether there is an assistant has none until it is loaded again.
- The browser tests' provider can hold the end of an answer back (`heldBack` in `fake-assistant-provider.ts`) and counts the requests that were broken off. `assistant-steps.ts` has the steps in the editor.
- Part 1's panel is in the design preview of a build for a server, `/draw/d/online-shop?show=assistant` (or `bun run dev`), and its states by the names in `apps/web/src/lib/features/assistant/fake-chats.ts`.
- The plan of `assistant-server` is in `docs/plans/archive/assistant-server/`; `docs/plans/13-assistant-answers.md` has the question, the events and Continue.
- `proposals-panel` has not started, so this task goes first: where a part extends `ChangeReviewState` for operations that have their ids, make it so that a proposal can use it as well.
- Another part session runs in `worktrees/proposals-server`, and `mcp-server` follows it. Leave `features/api/` and `features/mcp/` alone. It was not on develop when part 4 ended; when it is, merge it in, since both change the live connection's messages.
- The project is under Apache-2.0 since 2026-12-30: no code and no dependency under the GPL or AGPL.
- Decisions: D1 to D18.
- Files: `apps/web/src/lib/features/assistant/` (new: `load-assistant-panel.ts`, `editor-assistant.svelte.ts`, `open-assistant.ts`, `assistant-tab.svelte`, `assistant-opening.svelte.ts`, `assistant-commands.ts`, `assistant-consent.ts`), `apps/web/src/lib/i18n/assistant-command-messages.ts`, `apps/web/src/lib/features/shell/` (`diagram-editor.svelte`, `ai-menu.svelte`, `menu-bar.svelte`), `apps/web/src/lib/commands/command-registry.ts`, `scripts/bundle-size.ts`, `scripts/design-preview-flag.ts`, `performance-budgets.json`.
- Open questions: none.
