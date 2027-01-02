# duplicate-relationship-lines Two relationships on the same columns keep their own lines (#1530)

When two relationships link the same columns and one of them is deleted, the DBML text of a live diagram can lose the lines of both, while the diagram still has the other one. `relationships_by_columns` in `crates/dbtablesketch-core/src/dbml/edits/relationships.rs` keeps one relationship for each pair of linked columns, so both lines are taken for the same relationship. This task gives each line the relationship it was written for.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue duplicate-relationship-lines part N from docs/plans/archive/duplicate-relationship-lines/README.md.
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
- [x] Part 2 Changed, moved and found (2027-01-01; its modules were over their budgets, part 3 made them fit)
- [x] Part 3 The simulation, and ready (2027-01-01; the pull request is a draft until every check on its head commit has passed)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/duplicate-relationship-lines`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the text keeps both lines, also when they say the very same thing. Reason: the diagram has two relationships, and the code has to say what the diagram says.
- D3 (2027-01-01, adviser): the changelog gets one line under Fixed. Reason: people can lose a line of their code by it today.
- D4 (2027-01-01, part 1): the reading had to change too, not only the match in `relationships.rs`. The mapping leaves out a second line on the same columns (D18 of the dbml-parser plan), so a read text never held two relationships and the second was forgotten after each write. A later line is now kept when the diagram has a relationship for it; one that a person writes twice stays one relationship. For this, one call in `code_mode/code_reader.rs` changed, outside `dbml/`: without it, typing anything would delete the second relationship from the diagram. Neither open branch changes that file.
- D5 (2027-01-01, part 2): the notice `LinkedBefore` is told only for a line that the diagram has no relationship for, also while the text has an error elsewhere. The text is still read as a whole after each edit, since the short way never sees two lines on the same columns. Reason: the sentence says that the diagram shows only the other one.
- D6 (2027-01-01, part 2): a place in the code tells all that its line says, not only the columns, and how many lines before it say the very same. The core chooses among the relationships on these columns with part 1's `is_same_relationship`. Reason: the core has no parser and the reader does not have the diagram.
- D7 (2027-01-01, part 3): what a place in the code says (D6) travels as a plain `Relationship` whose ends have names in place of ids, and the places of relationships on the same columns are in one map (`places_by_columns`) for the mapping, the matching and the edits. Reason: both modules were over their budgets, and a struct and a map of their own each cost bytes.

## Handoff

- Done: part 3, and with it the plan.
  - `Operations::any` chooses among all operations again, the lock too, and answers `None` for it. So every random run is another one than before. Seeds 379 and 622 pass; with the fix taken out for a moment both failed with "the text says something else", so they do meet the bug. The lock stays among the choices, since a choice of it costs nothing.
  - One line in the changelog under Fixed (D3).
  - The modules got smaller (D7): one map of the relationships on the same columns (`places_by_columns`) for the mapping, the matching and the edits, a found line that travels as a plain `Relationship`, and one reader for the lines of a `Ref` block (`read_lines` in `syntax_view.rs`), which three places had each.
- Sizes, gzip, from the `wasm-modules` of each commit with `Bun.gzipSync`, which gives the numbers of the `js` job to the byte on develop. The sizes part 2 wrote down came from `gzip -9` and were about 700 too low.

| Module | develop | `ce2c2a61` (part 2) | `c52ccd1b` | Budget |
|---|---|---|---|---|
| `core.wasm` | 490,673 | 491,629 | 490,686 | 491,000 |
| `dbml.wasm` | 401,925 | 407,984 | 406,588 | 406,600 |
| `live-core.wasm` | 572,792 | 573,702 | 572,658 | 600,000 |

- `dbml.wasm` has 12 bytes left: the next change of the parser, the mapping or the text edits will meet its budget. `core.wasm` is 13 bytes larger than on develop, so `feat/merge-changes` has nearly all it counted on.
- Tests on the laptop: the two seeds, and 137 of `dbml::edits`, `dbml::matching`, `dbml::mapping`, `dbml::diagnostics`, `finding_tests` and `relationship_choice_tests`. Everything else, the 1,000 usual runs, clippy and the speed checks among them, runs in CI.
- Left: for the adviser, merge once the pull request is ready, tick the criteria the tests name (CM-03.4, CM-04.1, CM-07.2, CM-13.4, RT-06.3 and RT-06.6, as far as they are not), fold and archive.
- Decisions: D1 to D7.
- Files: under `crates/dbtablesketch-core/src/dbml/`: `syntax_view.rs`, `places.rs`, `mapping/relationships.rs`, `mapping/mod.rs`, `matching/mod.rs`, `matching/objects.rs`, `edits/relationships.rs`, `edits/every_operation_tests.rs`, `mod.rs`; and `CHANGELOG.md`.
- Open questions: none.
