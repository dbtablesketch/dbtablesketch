# Part 3: The prompts

## Goal

A chat that follows the prompt to the letter gives a link that works.

## Read first

1. This plan's README and part 2's Handoff.
2. AL-01 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D31 in `docs/plans/04-decisions.md`, Links from a chat.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/diagram-links/diagram-link.ts` reads `#ddl=` and `#patch=` with `?driver=` (`mysql`, `mariadb`, `pgsql`, `sqlsrv`, `sqlite`).
- Chats write links into Markdown: a bracket, a parenthesis, an asterisk, an underscore, a quote or a space that is not encoded cuts or changes the link. So the rule has to name every character that may stay as it is, and all others are encoded.
- A `#patch=` diagram without places is laid out by itself (PG-04.3), so the prompt needs no coordinates.
- For part 3, from the adviser: no test of parts 1 and 2 has run to its end yet, since each push cancelled the run before. Hold your first push until both Rust jobs (ubuntu-latest, windows-latest), js, website build, docker image and the e2e jobs have ended on `90a920a1`; read each by its own line, and mend what failed in a commit of its own. Write the size of `core.wasm` from the js job here.
- Begin with the check runs of `90a920a1`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `packages/core-protocol/src/link-prompts/` (new: `link-rules.ts`, `prompt-texts.ts`, `examples.ts`, each with a test), `apps/web/src/lib/features/diagram-links/prompt-links.test.ts` (new).

1. **`link-rules.ts`**: the characters that stay, the encoder a test uses, 8,000 characters for a chat's link and 64,000 for a program's, the driver names.
2. **`writePrompt(kind, dialect, appAddress)`** for SQL and for a patch: what to ask, the rules, one example with its link, and what to do when the link is too long (AL-01.4).
3. **The operations** a patch prompt explains come from the contract, few of them: tables with columns, relationships, enums, groups, notes.
4. **Tests**: fixtures encoded by the listed characters alone open as the same schema in every dialect; each example link opens; each patch example fits the contract; the prompt has no address but the given one and no name of a product.

## Steps

1. `git pull` on `feat/patch-contract-and-prompts`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AL-01.2, AL-01.3 and the units of AL-01.4 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Read each prompt once as a person who has never seen the app: nothing in it needs knowledge it does not give.
- Tick this part in README Status and rewrite README Handoff.
