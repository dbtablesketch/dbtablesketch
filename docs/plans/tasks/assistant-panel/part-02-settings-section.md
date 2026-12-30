# Part 2: The admin's section in the app

## Goal

An admin sets a provider up on the page, and an editor knows at its load whether there is one.

## Read first

1. This plan's README and part 1's Handoff.
2. AI-01.1 to AI-01.4 and AI-11.1 to AI-11.3 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The Handoff of `docs/plans/archive/assistant-server/README.md` about the section.
4. The files the Code section names.

## Known facts

- The section is built and shown in the design preview only (`apps/web/src/lib/features/assistant-settings/`); a test of `assistant-server` says that no page of the app has it: that test turns around here.
- The other sections of the page are in `apps/web/src/lib/features/settings/`; what the environment sets is shown there by one component.
- How the editor learns what a server can do: look for the answer that tells it about email, sharing or live editing, and add one field there. A person who is no admin learns host and model and nothing else, and only with edit on some diagram or at their question: decide and say it in Decisions.
- `describe-audit-event.ts` has no names for the settings `assistant.*` yet.

## Code

Files: `apps/web/src/lib/features/settings/`, `apps/web/src/lib/features/assistant-settings/`, the answer that tells the app what the server has and its Rust test, `apps/web/src/lib/features/audit/describe-audit-event.ts`, `apps/web/tests/server/assistant-settings.spec.ts` (new).

1. **The section** on the page, for admins, saved and tested against the fake provider.
2. **On or off** for the editor, with host and model; nothing when it is off or cannot work.
3. **The audit log's words** for its fields.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-01.1 has a server test that names it on the page; a Rust test shows what a person without the admin role learns.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No key is in any answer, also not in the browser's storage.
- Tick this part in README Status and rewrite README Handoff.
