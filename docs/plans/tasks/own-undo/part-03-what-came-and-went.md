# Part 3: What came and went

## Goal

Undoing an added object never takes another person's work with it, and undoing a delete brings back what still fits.

## Read first

1. This plan's README and part 2's Handoff.
2. RT-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The table Conflicts in D26 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- `operations/delete_objects.rs` also takes relationships, index parts, sample data, group memberships and enum uses; all are changes of the same step.
- Two tables with one name are allowed in the model and listed in Issues.

## Code

Files: `crates/dbtablesketch-core/src/editing/revert.rs`, `crates/dbtablesketch-core/src/validation/` only if a duplicate name is not listed yet.

1. **An added object** goes only as the step left it: another person's change of a field, a column, a relationship to it, or a table put into the added group refuses with `conflict` and names the object's kind and id.
2. **A deleted object** comes back with its id, position (the end when the list is shorter), layout and line shapes, even when objects around it are gone.
3. **Relationships** come back when the table and columns at the other end are there; the others are listed in the answer (`not_restored`, ids and names).
4. **References** to a schema, group or enum that has gone since are cleared or kept as the delete of that object does it: the document must pass `file_format`'s reader after every undo.
5. **A name taken since**: both stay, and Issues lists them.

## Steps

1. `git pull` on `feat/own-undo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-05.3 has Rust tests for a table, a column and a group; RT-05.4 for the id, the place, the line, a missing other end and a name taken.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Each test also reads the document back through the file format.
- Tick this part in README Status and rewrite README Handoff.
