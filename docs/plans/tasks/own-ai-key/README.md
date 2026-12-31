# own-ai-key A person's own AI key (#1368)

Task B13 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it everybody on a self-hosted server can use the assistant with a key they pay for themselves, beside or without the provider of the admin (D37, asked for by the owner on 2026-12-30).

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue own-ai-key part N from docs/plans/tasks/own-ai-key/README.md.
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
| Worktree | `worktrees/own-ai-key` | 2027-01-01 |
| Branch | `feat/own-ai-key` from `origin/develop` at `da571397`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1368] summary` | 2027-01-01 |
| Pull request | #1512 (draft; part 5 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #1368 (AI-13); part sub-issues #1507 to #1511 (label `part`) | 2027-01-01 |
| Criteria | AI-13.1 to AI-13.8 (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/own-ai-key`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1368] merge develop into feat/own-ai-key"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/own-ai-key/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task merges only once 0.5.0 is released (`docs/plans/03-feature-scope.md`): the last part marks the pull request ready and the adviser waits with the merge.
- A person never gives an address, on no way: they choose from a list, and the server looks the address up itself for each question. An account must not be able to make the server call a host of its choice.
- One key is never used in place of the other by itself, whatever fails. Every place that could do so has a test that counts the requests of both fake providers.
- A key is a `SecretSetting` from the moment it is read until it is a header, so that no `Debug` output has it. No test prints one, and no message of a provider is passed on or logged (AI-11.1 says why).
- Nothing of this is in the static build, on `/draw`, in shared views or in embeds.
- The owner allows lint and light tests on the laptop again for now (2027-01-01, until they say stop): eslint, svelte-check and the unit tests of the files a part changes, one at a time. Playwright, whole builds, whole suites and heavy cargo runs stay in CI. This goes before the rule above that forbids every check.
- `steady-speed` (#1503) changes how an answer is drawn (`answer-text.svelte`, `assistant-message.svelte`, `message-text/`) at the same time: leave those files alone. The assistant's panel is close to its size budget, so load the sections of this task with their own pages and not with the panel.
- Since #1437, which merges beside this task, a lint rule wants every name in the browser's storage through `storageName(...)` of `#lib/storage/storage-names.ts`. `canvas-threads` (#1504) has the migration 0029, so this task takes 0030 or the next free one.
- The names of files and functions below are those of 2026-12-30, before `assistant-panel` and `assistant-findings` were merged: look for them again before using them.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-design-preview.md` | opus | #1507 | The AI section of a person's settings, the admin's switch and list, and the menu entry, in the design preview (the look of AI-13.1, AI-13.5, AI-13.6) |
| 2 | `part-02-kept-on-the-server.md` | opus | #1508 | The table, the three routes, the admin's switch and list (AI-13.1, AI-13.2, AI-13.5's and AI-13.7's halves on the server) |
| 3 | `part-03-whose-key-a-question-uses.md` | opus | #1509 | Each question goes out with the right key and no other (AI-13.3, AI-13.4 and AI-13.7 on the server, AI-13.8's test request) |
| 4 | `part-04-in-the-app.md` | opus | #1510 | The two sections, the menu entry and the panel with one's own key (AI-13.4 to AI-13.6 in the browser, AI-13.8) |
| 5 | `part-05-keyboard-the-whole-way-and-ready.md` | opus | #1511 | The keyboard, one test of the whole way, the texts and the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 In the design preview (2027-01-01; Playwright, axe and the pictures run in CI, not read yet)
- [ ] Part 2 Kept on the server
- [ ] Part 3 Whose key a question uses
- [ ] Part 4 In the app
- [ ] Part 5 Keyboard, the whole way, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/own-ai-key`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the provider of a question stays the value `AskedProvider`, made in the one place that begins a question (D9 of `docs/plans/archive/assistant-server/README.md`). This task changes who makes it, and no adapter, loop or tool.
- D3 (2027-01-01, adviser): a person's row names its provider by an id of the list, `openai`, `anthropic` or the id of an admin's address, and never holds the address. The key is encrypted for the kind and the address it was entered for, as the instance's is, and for the account. Reason: an admin who changes an address would else send everybody's key to another host; now such a key does not decrypt and has to be entered again.
- D4 (2027-01-01, adviser): a question names the host and whose key the person saw, `own` or `instance`, and 409 `provider_changed` answers when either is another one now. Reason: AI-13.4, and the consent is for both.
- D5 (2027-01-01, adviser): the bounds of a question with one's own key (the longest answer, the reasoning effort) are the server's defaults, not the admin's values. Reason: those are chosen for the admin's model, and another model may refuse them.
- D6 (2027-01-01, part 1): the states of the section are at `/design-preview/own-ai-key/[[state]]` and the admin's at `/design-preview/assistant/own-keys...`, not under `?show=`. Reason: every settings page of the preview has its states at addresses, and an unknown one is not found. The menu entry (`?show=own-ai-key`) and the panel (`?show=assistant-own-key...`) are on the preview's diagram, by `?show=`.
- D7 (2027-01-01, part 1): the admin's switch and list are a card of their own below Assistant, "People's own keys", with a state of their own, and each change is saved at once. Reason: they work while the assistant is off, and Remove with its question would be odd if it then waited for Save.
- D8 (2027-01-01, part 1): `AssistantProvider.keyOwner` is optional. With it the panel has a line above the messages with whose key, the model, the host and Change; without it the panel is as before. The switch for the server's AI shows only when a key is set too, since without one there is nothing to replace.

## Handoff

- Done: part 1, in the design preview only. The person's section (`own-key-section.svelte`, `own-key-state.svelte.ts`), the admin's card (`own-key-rules.svelte`, `own-key-rules-state.svelte.ts`), the menu entry (`own-key-command.ts`, command `assistant.useOwnKey`) and the panel's line, consent and two failures with one's own key. The app itself shows none of it: `assistant-start-section.svelte` passes no `ownKeyRules`, no real page has the section, and nothing registers the command.
- Checked on the laptop: the unit tests of `assistant-settings/`, `assistant/` and `i18n/` (158 passed) and eslint on the changed files pass. svelte-check has only the 5 errors of the WASM modules, which are not built in this worktree; tests that need the core (29 in `src/lib/commands` and `shell`) cannot run here for the same reason.
- Not run yet: `tests/server/own-ai-key-preview.spec.ts` (every state in both themes, wide and at 360 px, axe, the keyboard), the size budgets (`totalGzipBytes`, `assistantPanelGzipBytes`) and every other CI check on part 1's commit. Part 2 reads them first. The pictures are in the artifacts `pictures-server-e2e-*`, named `own-ai-key-*` and `assistant-own-key*`.
- The check runs of the commit before (`5475f562`) had no failure, with CodeQL still open. `02de9ecd` was only local and went out with this part.
- Checked by the adviser on the commit, its choices D6 to D8 and the light tests it ran; the pictures in CI are not looked at yet
- Left: parts 2 to 5.
- For part 2, what the page expects: `OwnKeySettings` in `own-key-state.svelte.ts` (the list as id, name and host; `restReason` is `own_keys_off`, `address_gone` or `key_required`; the admin's provider as host and model, or none; the last failure as the admin's section has it) and `OwnKeyRules` in `own-key-rules-state.svelte.ts` (allowed, the addresses with id, name, kind, address and the number of people, and which of the two the environment sets). Field errors of `PUT` are read under `provider`, `model` and `key`. A list is saved whole, with the ids of the addresses that stay.
- For part 4: give `AssistantSection` its `ownKeyRules`, `AssistantPanel` its `keySettingsAddress`, and use `assistantMessages.ownKeyProblems` for failures with one's own key. While own keys are off and there is no key, the person's page should not have the section. The menu entry is only in the AI menu and the command palette, and a phone has no AI button. No CHANGELOG line yet, since no user sees it.
- For the owner to look at: the words of the section, and the example models `gpt-6.2-sol` and `claude-sonnet-5-6` (the first from the provider's model page on 2027-01-01), which get old.
- Decisions: D1 to D8.
- Files: those above, `i18n/own-ai-key-messages.ts`, `test-request.svelte`, `last-failure.svelte` and `test-failure-lines.ts` (taken out of the admin's section, now shared), `confirm-dialog.svelte`, `scripts/design-preview-flag.ts` (the static build has none of the person's section).
- Open questions: should a person see that an address of the admin begins with `http`, so that their key travels unencrypted? Now only the admin is warned, when adding it.
