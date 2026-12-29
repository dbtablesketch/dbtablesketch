# Answers

What a chat answers with when it gets the text of Take to your AI (AI-10.2),
and what that text shows it.

- `explained/<dialect>.json`: the schema the text's samples are written for
  (`diagram`, operations on a new diagram), each sample (`operations`, each to
  run alone on that schema) and the text's example (`example`, a patch). They
  come from `packages/core-protocol/src/link-prompts/answer-examples.ts`; after
  a change there write its values here, which its test compares.
- `changes/`: whole answers, with the words around their code blocks, about the
  online shop (`../online-shop/<dialect>.dbts.json`): new tables with
  relationships, a new column, a rename, a removal, a group with a note, and an
  answer in two code blocks. A file with a dialect in its name is for that
  dialect alone.
- `faulty/`: answers that must change nothing.
- `answers.json`: an entry for each answer with its `file`, the `dialects` it is
  for, and either `patches` (its code blocks) with how many objects of each kind
  a review lists as `added`, `changed` and `removed`, or its `problem`:

| Problem | What is wrong |
| --- | --- |
| `no_patch` | Words alone |
| `sql`, `dbml` | A schema in another language in place of a patch |
| `broken_json` | A code block that is no JSON |
| `version` | A patch of a later version |
| `refused` | A patch the core refuses with `code`, for the operation `op_index`. In `another-diagram.md` no id it names is in the diagram; in `object-is-gone.md` only one is not |

Read by:

- `packages/core-protocol/src/link-prompts/answer-text.test.ts` (the contract)
- `crates/dbtablesketch-core/tests/answer_fixtures.rs` (the core)
- `apps/web/src/lib/features/take-to-ai/read-answer.test.ts` (what is found in
  the text) and `apps/web/tests/e2e/take-to-ai-answer.spec.ts` (the editor)
