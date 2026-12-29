# Part 3: Markdown, and the whole document

## Goal

An agent reads the text the app exports, and a script takes a copy of everything that is drawn.

## Read first

1. This plan's README and part 2's Handoff.
2. AP-04.3 and AP-05 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. SV-06.2 in `docs/plans/acceptance/07-platform.md`.
4. The files the Code section names.

## Known facts

- `Accept` may name several types with weights; `*/*` and no header mean JSON. Whether a helper for this exists in the server: `grep -rn ACCEPT crates/dbtablesketch-server/src/features/`.
- `document` holds the bytes SV-06.2 answers: put them into the envelope as they are, without reading and writing them again, or numbers and the order of keys may change.
- A refusal is JSON also when Markdown was asked for, and `Vary: Accept` stands on it too.
- AP-05.2 needs `POST /v1/diagrams`: leave a note for `api-creating` in Handoff.
- The bound for `array_dims` is this part's first commit, `fix:[#208]`, in the core's `array_suffix` with a core test, so that every writer has it; then the server's own `MOST_ARRAY_DIMENSIONS` goes. `core.wasm` has a budget of its own: the change has to stay a few bytes. Look whether PostgreSQL's reader or our schema already says a sensible highest number, and take that one.
- `/schema` finds its place and level with `open_in_place`: `/schema-full` takes the same function.
- For part 2's change a list of what refers by `id`, `schema` and `name` is D7; the Markdown stays the core's text and gets none of it.
- When #1323 is merged by the time this part starts (`gh pr view 1323 --json state`), merge develop in first and solve the conflict as Handoff says; otherwise leave it to part 4.
- CI's runs of parts 1 and 2 were cancelled by the pushes after them, so hold this part's first push until every job on the starting commit has ended, and mend what failed there first.
- Begin with the check runs of `cab4ddd4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api/answer_form.rs` (new: which form and level a request wants), `crates/dbtablesketch-server/src/features/api/handlers.rs`, `dto.rs`, `routes.rs`, `route_rules.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_schema_markdown.rs`, `crates/dbtablesketch-server/tests/v1_whole_document.rs` (new).

1. **The form**: `?format=` before `Accept`, JSON without either, 422 for another `format`.
2. **Markdown** by the core's exporter for the whole diagram, equal byte for byte to the app's for the golden diagrams.
3. **`/schema-full`** with `revision`, `updated_at` and `document`.
4. **What is not in it**: a diagram with a version, a thread, a grant and a share id; the answer has none of them, nor the thread's text.

## Steps

1. `git pull` on `feat/api-reading`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The two new test files name AP-04.3, AP-05.1 and AP-05.3 and pass on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `openapi/v1.json` describes both forms of the answer, and `v1_get` checks the JSON one.
- Tick this part in README Status and rewrite README Handoff.
