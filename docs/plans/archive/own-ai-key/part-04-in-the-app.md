# Part 4: In the app

## Goal

A person sets a key and asks, and always sees whose key answers.

## Read first

1. This plan's README and part 3's Handoff.
2. AI-13 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. Part 1's components and part 3's Handoff.
4. The files the Code section names.

## Known facts

- The panel's consent is kept by account and host in `apps/web/src/lib/features/assistant/assistant-consent.ts`. It gets whose key it is; a consent from before this task is for the instance's key and stays good, so its name in the storage does not change.
- `apps/web/src/lib/features/assistant/editor-assistant.svelte.ts` asks once whether there is an assistant, when a person may edit. "Use your own AI key" is shown when there is none and one could be set, and it loads nothing of the panel.
- A key that was set in the settings reaches an open editor at its next load (AI-01.4 says the same of the admin's settings). Coming back from the settings is such a load.
- The chat of a diagram is kept for the account (AI-09) and goes on under the other key: only the consent is asked for again.
- How many messages are left (AI-11.6) is not shown with one's own key.
- The JavaScript of the settings pages counts for `totalGzipBytes`; the section is loaded with its page.
- **First of all merge develop** (`git fetch && git merge origin/develop -m "chore:[#1368] merge develop into feat/own-ai-key"`), keeping both sides, and push at once. The pull request conflicts, so GitHub started no CI on `8a21b0c2`: there is no run to wait for or to protect, and part 3's Rust is compiled for the first time by this push. This goes before the last line of this list for the first push only.
- After that push look that the CI workflow has really started on your commit (`gh run list --branch feat/own-ai-key --limit 5`). Work on this part while it runs, and hold your second push until the jobs `rust (ubuntu-latest)`, `rust tests (SQLite)` and `server tests (PostgreSQL 15)` on it have ended or have shown their errors; mend those in a commit of their own.
- The weekly usage of the owner's account is near its limit until 08:00 on 2027-01-01. If the adviser tells you to stop, commit what you have, write Handoff and end.
- Begin with the check runs of `8a21b0c2`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/assistant-settings/own-key-section.svelte`, `own-key-state.svelte.ts`, `assistant-section.svelte`, `apps/web/src/lib/server-api/own-ai-key-client.ts` (new), `shown-provider-client.ts`, `apps/web/src/lib/features/assistant/assistant-consent.ts`, `assistant-panel.svelte`, `editor-assistant.svelte.ts`, `apps/web/src/lib/features/shell/ai-menu.svelte`, `apps/web/tests/server/own-ai-key.spec.ts`, `own-ai-key-off.spec.ts`, `own-ai-key-changes.spec.ts` (new).

1. **The person's section** on `/settings/account`, with every state of part 1, and the test request.
2. **The admin's switch and list**, those from the environment shown and not changeable.
3. **The panel** names the key's owner, the host and the model, and what a refused key means and where to change it, with a link to the section.
4. **Changes in the middle**: the admin turns own keys off, removes the address, or the person switches to the instance's provider, while a panel is open: the next question answers `provider_changed`, and the panel asks anew or says what to do.
5. **Nowhere else**: `assistant-nowhere-in-public.spec.ts` and `assistant-off.spec.ts` get the entry and the section.

## Steps

1. `git pull` on `feat/own-ai-key`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-13.4, AI-13.5, AI-13.6 and AI-13.8 have Playwright tests that name them.
- The field of the key is empty after saving and after a reload, and no request or answer in the test's record has the key but the one that saved it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The browser does not offer to keep the key as a password of this site.
- Tick this part in README Status and rewrite README Handoff.
