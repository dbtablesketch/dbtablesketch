# Part 8: Code with several people

## Goal

One types while another draws or types, and nobody loses a character.

## Read first

1. This plan's README and part 7's Handoff.
2. RT-06 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The Handoff of `live-code` (its plan folder is in `docs/plans/archive/live-code/` or `tasks/`), above all what it says for `live-editor`.
4. The files the Code section names.

## Known facts

- `features/code-mode/code-sync.svelte.ts` sends typed text after CM-03.5's pause and takes `dbml.edits`; `typed-changes.ts` moves the one behind the other.
- The code view asks for the code again after `live.start` when the diagram has a text. `live.waiting` has `has_unsent_code`, `not_applied` has `is_code_kept`, a batch written anew sends `dbml.rewritten`.
- The first change after a diagram was opened on the server reads its whole text (0.26 to 0.44 s on 2,000 tables), and so does code that changes an enum: the answer to such a batch comes late, and nothing may look stuck or be sent twice.
- While connected the text edits of a canvas change come from the server only (D17 of `live-code`).
- `simulated-code-core.ts` stands in for the core in Vitest.
- Wait for the whole run of `51fa46bd` before your first push and read it to its end, the Windows job too (it has had no result since part 5). The seven mended server e2e tests have to pass there; the selection fault is only shown to be gone by that run.
- Typed code in no batch (`kept.hasUnsentCode`) comes back only with the draft's whole document, which ends in the conflict question when others changed anything (Handoff). RT-06.2 wants more: keep the typed text itself with the revision it was typed over, open the diagram of now, and put the text back into the code editor as typed changes over that, with its errors marked. Where it no longer fits, show it beside with Copy text. Nothing of others is replaced.
- Tests of typing send single keys with a delay, in both editors at once, at the start, the middle and the end of a line that the other one is changing, and with an emoji and a letter outside ASCII before the cursor: positions in the core, in JavaScript and on the server count differently.
- Look at the time of a key press with incoming edits on the generated text of 2,000 tables: CM-03.6's 50 ms for the longest task hold here too (part 10 measures RT-01.2 and RT-01.9; say in Handoff what you saw).
- The static build has about 1.5 kB of JavaScript left in its budget: what only a server needs is loaded through `load-live-saving.ts` or a neighbour of it.
- Begin with the check runs of `51fa46bd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/code-mode/` (`code-sync.svelte.ts`, `session-code-source.ts`, `typed-changes.ts`), `apps/web/src/lib/features/live/`, `apps/web/tests/server/live-code.spec.ts`, `apps/web/tests/server/live-code-and-canvas.spec.ts` (new).

1. **Incoming edits** keep cursor, selection and scroll place at their text (RT-06.1), also while one types and during the pause.
2. **Code with errors** stays here: the save status, asking before closing, and the draft after a reload (RT-06.2, D6).
3. **`code_conflict`**: the text stays, its errors are marked, the sentence names who and what (RT-06.4).
4. **Drawing beside typing** (RT-06.5), for each command of CM-04.1 in Rust and once in Playwright, with errors in the code too.
5. **Undo** in the code editor and on the canvas take back one's own only (RT-06.7 is tested in Rust).
6. **`dbml.wasm`** loads for whoever opens the code and for nobody else.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-06.1, RT-06.2, RT-06.5 and the Playwright halves of RT-06.3 and RT-06.4 have their tests; every spec of Code mode passes on a live diagram.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Two people typing in one table's block, by hand in the test's trace: no character jumps.
- Tick this part in README Status and rewrite README Handoff.
