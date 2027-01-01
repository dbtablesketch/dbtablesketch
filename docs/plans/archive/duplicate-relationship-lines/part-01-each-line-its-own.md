# Part 1: Each line its own relationship

## Goal

Deleting one of two relationships on the same columns leaves the other's line in the text, whichever is deleted and in whichever form they stand.

## Read first

1. This plan's README.
2. Issue #1530 (`gh issue view 1530`).
3. `crates/dbtablesketch-core/src/dbml/edits/relationships.rs`.
4. `columns_linked_twice` and its use in the same file, with the tests of it in `relationship_place_tests.rs`.
5. The files the Code section names.

## Known facts

- `by_columns` is made by `collect()` into a `HashMap`, so of two relationships with the same `linked_ends` the last of the schema wins. Each line on those columns is then taken for that one: when it goes, both lines go, and when the other goes, no line does.
- `linked_ends` does not know a direction or a kind: `a.x > b.y` and `b.y < a.x` have the same key, and so has a one-to-one on the same columns.
- A comment in `take_out_relationships` says that of a link written twice only the first shows. So a text that a person writes with a link twice may give one relationship, while two that were drawn on the canvas give two. Both cases have to work: look at how `mapping/relationships.rs` reads such a text before changing anything.
- `places.rs` and `follow_blocks.rs` match by `linked_ends` too; they belong to part 2.

## Code

Files: `crates/dbtablesketch-core/src/dbml/edits/relationships.rs`, a new `duplicate_relationship_tests.rs` beside it (named in `edits/mod.rs` as the other test files are).

1. **The tests first**, each on two relationships on the same columns, deleting the first and then, in another test, the second: two `Ref` lines; two lines in one `Ref` block; a `ref` setting and a `Ref` line; two `ref` settings on the two columns. Each says the whole text after the change. See which fail.
2. **The match**: the value for a pair of columns becomes all of its relationships, in the schema's order. A line takes the one that says the same as it does (operator, name, settings); when several do, or none does, it takes the next that no line has taken yet. A relationship is given to one line only, so the order in which settings and lines are read has to be the same wherever the match is made.
3. When the text has more lines than there are relationships, as in a text with a link written twice, a line that is left over keeps what it does today.
4. `edit_relationships`, `take_out_relationships` and `columns_linked_twice` use the same match.

## Steps

1. `git pull` on `fix/duplicate-relationship-lines`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each test of step 1 passes for either relationship.
- The tests that were there before pass unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
