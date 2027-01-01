# Part 3: Whose key a question uses

## Goal

Two people ask at the same moment, and each provider sees only what was meant for it.

## Read first

1. This plan's README and part 2's Handoff.
2. AI-13 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D9 and D31 to D33 in `docs/plans/archive/assistant-server/README.md`.
4. Part 2's Handoff.
5. The files the Code section names.

## Known facts

- `provider_now` in `crates/dbtablesketch-server/src/features/assistant/answering.rs` is the one place that says where a question goes. It gets the person and answers with the provider, its bounds, the messages a day and whose key it is.
- `begin_answer` counts a message by `usage.begin_message` before it takes a place, and the tokens are added as the provider tells them: with one's own key neither happens, while the places of `open_answers` and every bound of time hold.
- `keep_failure` writes the instance's last failure, which the admin reads. With one's own key the person's row gets it instead.
- An answer can take many requests over minutes. The key is taken when the question begins and is used until that answer ends; "from the next question on" in AI-13.5 is this. A suspended person's session ends, and with it the answer (AI-01.5's check between the requests).
- `test_request.rs` runs the admin's test through `provider_for_test`. It names steps and failures and never the provider's words: the person's test is the same with another provider value and a route of its own, one at a time for a person.
- What the editor asks to learn whether there is an assistant (`shown-provider-client.ts` in the app, its route on the server) says `own` or `instance` too, and, without any provider, whether a key of one's own could be used.
- The tests' fake providers are in the tests of `assistant-server`; two of them at once, each with its requests recorded, is what AI-13.3 asks for.
- Part 2's Rust was never compiled. Hold your first push until the jobs `rust (ubuntu-latest)`, `rust tests (SQLite)` and `server tests (PostgreSQL 15)` on `f279f076` have ended or have shown their errors, and mend those first, in a commit of its own. Work on this part while they run.
- `server tests (PostgreSQL 15)` ends with a step that upgrades from each release. Until 0.1.0-beta.4 is fully published that step fails ("has no SHA256SUMS" or a missing image) with every test passed: no fault of yours.
- Begin with the check runs of `f279f076`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/answering.rs`, `usage.rs`, `service.rs`, `test_request.rs`, `own_keys/`, `dto.rs`, `crates/dbtablesketch-server/tests/own_ai_key_questions.rs`, `own_ai_key_test_request.rs` (new).

1. **The rule in one function**, tested as a table: own key usable, switch, instance provider usable, own keys allowed, each yes or no; the answer is own, instance, or none with whether a key could be set.
2. **`provider_changed`** for another host or another owner of the key (D4 of this plan).
3. **A refused key** (401, 403) and one out of credit (402, 429 with the provider's code) each have a failure of their own that says it is the person's key; the test counts no request at the other provider.
4. **`POST /api/account/assistant-key/test`**.
5. **AI-13.7**: the numbers of the instance before and after, the day's limit used up and one's own key still working, 20 answers on the instance still being the bound.

## Steps

1. `git pull` on `feat/own-ai-key`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-13.3 and AI-13.7 have Rust tests that name them, on both databases, and AI-13.4 and AI-13.8 have their Rust halves.
- Two people with 20 questions each, sent together: every recorded request has the key of the person whose question it holds.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `git grep` finds no other call that makes an `AskedProvider`.
- Tick this part in README Status and rewrite README Handoff.
