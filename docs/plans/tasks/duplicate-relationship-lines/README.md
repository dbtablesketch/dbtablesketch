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
- [x] Part 2 Changed, moved and found (2027-01-01; the size of `core.wasm` and the rest of CI on `ce2c2a61` still open)
- [ ] Part 3 The simulation, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/duplicate-relationship-lines`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the text keeps both lines, also when they say the very same thing. Reason: the diagram has two relationships, and the code has to say what the diagram says.
- D3 (2027-01-01, adviser): the changelog gets one line under Fixed. Reason: people can lose a line of their code by it today.
- D4 (2027-01-01, part 1): the reading had to change too, not only the match in `relationships.rs`. The mapping leaves out a second line on the same columns (D18 of the dbml-parser plan), so a read text never held two relationships and the second was forgotten after each write. A later line is now kept when the diagram has a relationship for it; one that a person writes twice stays one relationship. For this, one call in `code_mode/code_reader.rs` changed, outside `dbml/`: without it, typing anything would delete the second relationship from the diagram. Neither open branch changes that file.
- D5 (2027-01-01, part 2): the notice `LinkedBefore` is told only for a line that the diagram has no relationship for, also while the text has an error elsewhere. The text is still read as a whole after each edit, since the short way never sees two lines on the same columns. Reason: the sentence says that the diagram shows only the other one.
- D6 (2027-01-01, part 2): a place in the code tells all that its line says, not only the columns, and how many lines before it say the very same. The core chooses among the relationships on these columns with part 1's `is_same_relationship`. Reason: the core has no parser and the reader does not have the diagram.
- D7 (2027-01-01, part 3): what a place in the code says (D6) travels as a plain `Relationship` whose ends have names in place of ids, and the places of relationships on the same columns are in one map (`places_by_columns`) for the mapping, the matching and the edits. Reason: both modules were over their budgets, and a struct and a map of their own each cost bytes.

## Handoff

- Part 3, under way: the random operations can choose the lock (answered with `None`, as the issue says), and seeds 379 and 622 pass. With the fix taken out for a moment both fail with "the text says something else", so they still meet the bug. Changelog line written.
- Size of `ce2c2a61`, measured from its `wasm-modules` with `Bun.gzipSync` (the `js` job's own way; on develop it gives the job's numbers to the byte): `core.wasm` 491,629 of 491,000 and `dbml.wasm` 407,984 of 406,600, both over. The sizes of part 2 further down came from `gzip -9`, which gives about 700 less. So the code got smaller: with one map for the three (D7, `2da68898`) `core.wasm` is 490,687 and `dbml.wasm` 406,845, still 245 over. Then the lines of a `Ref` block are read in one place too (`read_lines` in `syntax_view.rs`).
- Done: part 2; its size is not confirmed yet (see Left). Changing, moving and finding one of two relationships on the same columns touches its own line.
  - Already right with part 1's match, now tested: the kind, name, color and a swap of either; a setting that has to become a `Ref`; renaming the table; deleting the shared column and bringing both back; moving them to the columns and to `Ref` lines. `follow_blocks.rs` is not changed: with two new ones at once its own reading reports the second line, so the whole text is read.
  - Mended, `places.rs`: each `Ref` line leads to its own relationship (`WrittenRelationship`, `id_of_written`). Of lines that say the very same, the first is the first in the diagram, `ref` settings before `Ref` lines. When such twins name their table in different ways (an alias and a name), both lead to the first.
  - Mended, the notice: `forget_known_links` in `matching/mod.rs`, called before `diagnose` in `edits/mod.rs` and `code_reader.rs`.
- What a person reads: nothing when the diagram has a relationship for each line. For a line more than that: "Line N links the same columns, so the diagram shows only that relationship.", at that line.
- Tests: the 56 of `dbml::edits` passed on the laptop, the 13 of `duplicate_relationship_tests.rs` among them. Not run yet: everything else, with two new ones in `code_mode/finding_tests.rs`, clippy and the speed checks.
- CI of part 1 (`09c49ea7`): what had run passed (the changes jobs and `wasm`), nothing had failed; the rest was still queued and is cancelled by this push.
- Develop is merged in (`f90ff476`, with the lock), so part 3 can start from it.
- Size: the first commit of this part (`a6e56755`) was too large (gzip: `core.wasm` 491,073 of 491,000, `dbml.wasm` 407,543 of 406,600; after part 1 they were 489,815 and 403,642), so the next one says the same with less code.
- Checked by the adviser on the Handoff and the changed files were read; the size of core.wasm and CI on ce2c2a61 were still open
- Left: the size of `core.wasm` on `ce2c2a61` is still open. Part 3 reads it from the `js` job of that commit first, with `dbml.wasm` beside it, before it pushes anything (a push cancels the run), and writes both here. When one is over its budget, the code has to get smaller still; the budget is not raised. Then part 3 itself, which also writes the changelog line (D3).
- This commit is only local, so that the run goes on; part 3's first push takes it along.
- Decisions: D1 to D6.
- Files: `dbml/places.rs`, `dbml/matching/mod.rs`, `dbml/mapping/mod.rs`, `dbml/mapping/relationships.rs`, `dbml/mapping/problems.rs`, `dbml/edits/mod.rs`, `dbml/edits/relationships.rs`, `dbml/edits/duplicate_relationship_tests.rs`, `dbml/mod.rs`, `code_mode/code_reader.rs`, `code_mode/finding_tests.rs`.
- Open questions: none.
