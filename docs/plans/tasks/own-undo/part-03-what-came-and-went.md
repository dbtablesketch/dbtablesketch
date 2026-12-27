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
- Do not wait for CI at the end of this part (README, Rules); step 4 of this file is older than that rule.
- Read the job `rust (ubuntu-latest)` of the handover commit first: it is the first run that has the tests of parts 1 and 2, the numbers of "Undo speed of the native core (RT-05.7)" and the step "Protocol types match their Rust source (CR-03.13)" on the three type files written by hand. Fix what failed in a commit of its own, and write the numbers into Handoff.
- Measure speed only in CI, never on the laptop (owner, 2026-12-27; no tests and no timing runs there).
- `core.wasm` has 1,206 bytes left (462,794 of 464,000, D6). Make new code small first; when it still needs more, raise `coreGzipBytes` with the numbers in Decisions.
- What `changes.revert` is given comes from a browser: an object in it that breaks a rule, or a list that does not fit, has to end in a failure with the document as it was, never in a panic.
- Begin with the check runs of the branch's newest commit (the handover after `e061bfed`; its push cancels the run of the one before).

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
