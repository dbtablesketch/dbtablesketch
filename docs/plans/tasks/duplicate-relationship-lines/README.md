# duplicate-relationship-lines Two relationships on the same columns keep their own lines (#1530)

When two relationships link the same columns and one of them is deleted, the DBML text of a live diagram can lose the lines of both, while the diagram still has the other one. `relationships_by_columns` in `crates/dbtablesketch-core/src/dbml/edits/relationships.rs` keeps one relationship for each pair of linked columns, so both lines are taken for the same relationship. This task gives each line the relationship it was written for.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue duplicate-relationship-lines part N from docs/plans/tasks/duplicate-relationship-lines/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/duplicate-relationship-lines` | 2027-01-01 |
| Branch | `fix/duplicate-relationship-lines` from `origin/develop` at `2faa5643`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1530] summary` | 2027-01-01 |
| Pull request | #1534 (draft; part 3 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | bug #1530; part sub-issues #1531 to #1533 (label `part`) | 2027-01-01 |
| Criteria | none new; the tests name #1530 and the criteria of code mode that they hold (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `fix/duplicate-relationship-lines`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1530] merge develop into fix/duplicate-relationship-lines"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/duplicate-relationship-lines/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Change the Rust under `crates/dbtablesketch-core/src/dbml/` only, with its tests, and `CHANGELOG.md`. `feat/merge-changes` and `feat/diagram-lock` are open beside this one and both change `every_operation_tests.rs`: leave that file alone until the lock is in develop (part 3).
- `core.wasm` is close to its budget and `feat/merge-changes` counts on the same bytes: keep the change small, without a new dependency or a second copy of a generic map. Never raise the budget here; when it does not fit, say so in Handoff and end blocked.
- CI is busy: push once at the end of a part, not after every commit. This goes before the rule above about pushing after every commit.
- Small Rust tests are allowed on the laptop for now (owner, 2027-01-01), one command at a time and only the tests of `dbml::edits`; then `cargo clean`. Everything else runs in CI. This goes before the rule above that no test runs on the laptop, for these tests alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-each-line-its-own.md` | opus | #1531 | Deleting either of two relationships on the same columns takes out its own line alone |
| 2 | `part-02-changed-and-moved.md` | opus | #1532 | Changing, moving and finding one of the two touches its own line |
| 3 | `part-03-simulation-and-ready.md` | opus | #1533 | The random runs pass with the two seeds, and the pull request is ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 Each line its own relationship (2027-01-01; CI on the commit still open)
- [ ] Part 2 Changed, moved and found
- [ ] Part 3 The simulation, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/duplicate-relationship-lines`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the text keeps both lines, also when they say the very same thing. Reason: the diagram has two relationships, and the code has to say what the diagram says.
- D3 (2027-01-01, adviser): the changelog gets one line under Fixed. Reason: people can lose a line of their code by it today.
- D4 (2027-01-01, part 1): the reading had to change too, not only the match in `relationships.rs`. The mapping leaves out a second line on the same columns (D18 of the dbml-parser plan), so a read text never held two relationships and the second was forgotten after each write. A later line is now kept when the diagram has a relationship for it; one that a person writes twice stays one relationship. For this, one call in `code_mode/code_reader.rs` changed, outside `dbml/`: without it, typing anything would delete the second relationship from the diagram. Neither open branch changes that file.

## Handoff

- Done: part 1. Deleting either of two relationships on the same columns takes out its own line alone: two `Ref` lines, two lines of a block, a setting and a line, two settings, and two that say the very same.
  - `mapping/`: `MappedText::linked_again` has the later lines on the same columns; `relationship_of` makes a relationship from what a line says.
  - `matching/`: `keep_known_text` (`keep_relationships`) gives each line the relationship that says the same, then the next on its columns, and drops a later line that the diagram has none for.
  - `edits/relationships.rs`: `relationship_said` is the match. A line that says what none of them does goes with the first one and does not take the next free one: every relationship in a read text has a line that says the same, so a free one still has its line to come.
- Tests: the 51 of `dbml::edits` passed on the laptop, the 8 new ones of `duplicate_relationship_tests.rs` among them. Not run yet: everything else, with the new `typing_keeps_two_relationships_on_the_same_columns` in `code_mode/relationship_choice_tests.rs`, clippy, the size of the wasm files and the speed checks. CI on part 1's commit is still open: part 2 reads it first.
- Checked by the adviser on the match, its use in all three places and the tests of each form were read; CI on the commit was still queued
- Left: parts 2 and 3.
- For part 2:
  - `places.rs` still finds the first of two by its columns.
  - `follow_blocks.rs`: a text with two lines on the same columns has a notice, so `known_text` is `None` and the whole text is read. The short way never sees two.
  - The notice `LinkedBefore` ("the diagram shows only that relationship") is still told when the diagram has both, which is not true then. It also keeps the short way off, so change only what is told.
  - `take_out_relationships` can now move each of the two; no test covers that yet.
- Decisions: D1 to D4.
- Files: `dbml/mapping/mod.rs`, `dbml/mapping/relationships.rs`, `dbml/matching/mod.rs`, `dbml/matching/objects.rs`, `dbml/edits/mod.rs`, `dbml/edits/relationships.rs`, `dbml/edits/duplicate_relationship_tests.rs`, `dbml/mod.rs`, `code_mode/code_reader.rs`, `code_mode/relationship_choice_tests.rs`.
- Open questions: none.
