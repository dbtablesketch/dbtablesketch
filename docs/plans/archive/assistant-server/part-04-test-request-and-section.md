# Part 4: Send a test request, and the section

## Goal

An admin finds out before anybody else whether this provider will do.

## Read first

1. This plan's README and part 3's Handoff.
2. AI-01.1, AI-11.1, AI-11.2 and AI-11.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. Settings of the instance in `docs/plans/11-ui-architecture.md`.
4. The files the Code section names.

## Known facts

- Send a test mail is the pattern on both sides (`crates/dbtablesketch-server/src/features/email/test_mail.rs`, `apps/web/src/lib/features/settings/email-section.svelte`, `email-settings-state.svelte.ts`).
- A real request's size: the instructions, the contract and a schema at its bound. The word stands at the very beginning, so a server that drops the start has lost it.
- The design preview has pages of its own (`features/design-preview/`), in no build for users; `PUBLIC_DESIGN_PREVIEW` decides.
- The tests of parts 1 to 3 have never run to their end, since each push cancelled the run before. So this part pushes nothing until the jobs `rust (ubuntu-latest)`, `server tests (PostgreSQL 15)`, `docker image` and `server e2e` on the commit named below have ended: build and commit meanwhile, look now and then, fix what failed first, and push once with everything. If they have not ended when the part is finished, wait for them; this goes before the rule not to wait.
- Later a person sends a test request with a key of their own (AI-13.8): the six steps take the `AskedProvider` as a value.
- Begin with the check runs of `d448de8e`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/test_request.rs` (new), `handlers.rs`, `routes.rs`, `apps/web/src/lib/features/assistant-settings/` (new: `assistant-section.svelte`, `assistant-settings-state.svelte.ts` and its test), `apps/web/src/lib/i18n/assistant-settings-messages.ts` (new), a page of the design preview, `crates/dbtablesketch-server/tests/assistant_test_request.rs` (new).

1. **`POST /api/instance/assistant/test`** by row C2: 200, or 502 `assistant_failed` with the step, the status and the code, at most 120 seconds.
2. **The six steps** for both kinds.
3. **The section**: kind, address, model, key, longest answer, reasoning effort, messages a day, the warning for `http` with a key, what the environment sets, the last failure, Send a test request.
4. **The preview's page** for the owner's look, by keyboard and with axe in both themes. No page of the app imports it: a test looks at the build.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-11.1 has Rust tests that name it for each step and both kinds; the section has Vitest and a preview test.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The static and the server build have no file with a text of the section.
- Tick this part in README Status and rewrite README Handoff.
