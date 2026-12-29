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
