# Part 3: The assistant, for people and for the admin

## Goal

An admin sets a provider up knowing what is sent to it, and people ask for changes and apply what they want.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/archive/docs-for-beta-3/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. What is new since the last beta: `git diff v0.1.0-beta.3 develop -- CHANGELOG.md | grep '^+- '`.
4. The Handoffs of `docs/plans/archive/assistant-server/README.md` and `assistant-panel`, and of `assistant-findings` (in `tasks/` or `archive/`).
5. The files the Code section names.

## Known facts

- `feat/assistant-findings` (#1490) adds quick actions, findings as cards, what gets lost, and Arrange tables. When it has not merged into `develop` when this part begins, read it with `git show origin/feat/assistant-findings:<file>`, write the pages for it, and say so in Handoff.
- The chat is in the browser alone, until New chat or signing out; what is sent to the provider is in the consent (`assistant-messages.ts`).
- `config.example.toml` and `assistant-settings-messages.ts` have the settings; `configuration-page.test.ts` compares the table of variables with the code.
- `feat/assistant-findings` has not merged yet (run 52939223265 found two tests to mend, no missing feature): read what it adds from `origin/feat/assistant-findings`, whose newest code can still be in its worktree unpushed. Its plan's Handoff and `body.md` in `~/prefetch/dbtablesketch/assistant-findings/` say what is new.
- Part 2's Handoff says where `assistant.md` is linked from and its place in `meta.json`. The review is explained in `your-own-ai.md#the-review`: link it.

## Code

Files: `docs/wiki/ai-and-programs/assistant.md`, `docs/wiki/self-hosting/assistant.md` (new), both `meta.json`, `docs/wiki/self-hosting/configuration.md`, `accounts-and-settings.md` where they need it.

1. **`self-hosting/assistant.md`**: the kinds of provider and a local model, address, model and key, the secret key that encrypts it, Send a test request and what each failed step means, messages for each person a day, the last failure and the use of 30 days, what is sent and what never is, turning it off.
2. **`ai-and-programs/assistant.md`**: who can ask, the first message and its consent, the four quick actions and the selected tables, a suggestion and its review (a link), findings and their badges, Apply on a card, Review selected, Arrange tables, Undo all, where the chat is kept.

## Steps

1. `git pull` on `docs/docs-for-beta-4`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every setting the page of the assistant shows is on `self-hosting/assistant.md`, compared by hand with the code.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- What is sent to the provider is said before how to set it up.
- Tick this part in README Status and rewrite README Handoff.
