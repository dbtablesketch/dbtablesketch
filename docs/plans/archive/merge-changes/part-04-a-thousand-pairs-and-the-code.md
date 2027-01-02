# Part 4: A thousand pairs, and the code

## Goal

The merge is right for changes nobody thought of, and a person's comments in the code stay.

## Read first

1. This plan's README and part 3's Handoff.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. CM-03.7 in `docs/plans/acceptance/` (`grep -rn`).
4. Part 3's Handoff.
5. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/editing/random_steps_tests.rs` and `crates/dbtablesketch-core/src/live/simulation_tests.rs` make random operations with printed seeds: take their generator, and see that it makes every operation of `apply`'s list, places and sample data too.
- "Changes that do not meet" is judged by the review: a pair without a conflict and without a field both sides wrote. Then swapping the sides gives the same document apart from the order of lists, where `mine` comes first: say in the test what is compared, and sort lists only there.
- "Every change of either side is in it or was listed": walk the changes from `base` to each side and look for each value in the result, or for its conflict. This is written apart from the merge's own code, else it proves nothing.
- `dbml_text` null means that there is no text of a person's. When only `other` changed the text, its text is taken; when only `mine` has, mine stays and the merged changes are written into it by the edits that follow every operation (`dbml/edits/`); when both did, the same, and `other_text_changed` says that comments of the other's are left out. With nothing changed on my side the result is `other` byte for byte, its text included.
- `core.wasm` reads no DBML; `dbml.wasm` does, outside of it, and the core waits for the answer (`code_mode/code_session.rs`, `wait_for_text`). A text taken from `other` was read by whoever wrote it, but may read to another schema than the merged one: it is then written again, as on open.
- The run on `8d4fb0f5` is the first with part 3's code and gives the size of `core.wasm` (job `js`). Hold your first push until `js`, `rust (ubuntu-latest)`, `rust tests (SQLite)` and `server tests (PostgreSQL 15)` on it have ended, and mend what they show in a commit of its own. Write this part meanwhile. `js` prints every size also when it fails on the app's total JavaScript.
- Two small gaps part 3's Handoff names belong to this part: no test of the two ways the text goes yet, and `merge.apply` does not look at another `code_relationships` while the code has errors, which `apply` refuses (`refuse_unwritable_choice`).
- Heavy cargo runs stay in CI (owner, 2027-01-01: light tests only on this laptop): run the one test file you work on, with few pairs, and let CI run the thousand.
- #1482 is about to merge. Once it is in develop, merge develop in with your push, so that `js` can become green.
- The weekly limit was reset at 08:00 on 2027-01-01, so earlier words about stopping near it are past.

## Code

Files: `crates/dbtablesketch-core/src/merging/random_pairs_tests.rs`, `merged_text.rs` (new), `crates/dbtablesketch-core/tests/merge_code.rs` (new), fixtures with comments.

1. **1,000 pairs** with a printed seed each and a way to run one seed alone; the three properties of PG-19.4 and that the format's reader takes every result; for a pair with conflicts one random set of choices.
2. **The text**, by the four cases of the facts, with comments above, beside and between blocks, and a text with an error in it, which is never replaced.
3. **The time** of a review and an apply on two versions of the 2,000-table diagram, as an example beside `live_speed`, with the numbers in Handoff.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-19.4 and the fixtures of PG-19.9 have Rust tests that name them.
- The random test takes at most 60 seconds in CI's debug build; fewer tables in each document, not fewer pairs.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A bug that a seed found has a fixture of its own as well.
- Tick this part in README Status and rewrite README Handoff.
