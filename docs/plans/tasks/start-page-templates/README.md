# start-page-templates Tools and templates on the start page (#223)

The owner asked on 2026-12-27: the start page no longer shows the design previews; it shows the tools, so people know there are some, and five templates of common apps that open in the real editor. Nothing opens by itself, and choosing a template again gives it fresh. The planned gallery of 200 and more templates is dropped: five are enough, more would waste storage. It covers TP-01 (new wording) and IM-12.5.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue start-page-templates part N from docs/plans/tasks/start-page-templates/README.md.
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
| Worktree | `worktrees/start-page-templates` | 2026-12-27 |
| Branch | `feat/start-page-templates` from `origin/develop` at `a92fcbed`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#223] summary` | 2026-12-27 |
| Pull request | #1123 (draft; part 4 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #223 (TP-01), with #225 (TP-03) and #227 (TP-05), which go into it; #224, #226, #228 and #287 are dropped; part sub-issues #1119 to #1122 (label `part`) | 2026-12-27 |
| Criteria | TP-01.1 to TP-01.7 and IM-12.5, which part 1 writes (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/start-page-templates`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#223] merge develop into feat/start-page-templates"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/start-page-templates/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The five templates are Online shop (PostgreSQL, the full demo), Blog (PostgreSQL), Team project tracker (PostgreSQL), Booking (PostgreSQL) and School (MySQL). No sixth.
- Tables, names, texts and sample data are written by us. Nothing is taken from another product's templates, and no other diagram product is named. Sample people and addresses are made up, emails end in `example.com`.
- The design preview's pages stay at their addresses (`/d/online-shop` and `/design-preview/...`), and nothing in them changes: the parity tests compare the canvas with them. Only the links to them leave the start page, in every build.
- The start page's first load stays within `firstLoadGzipBytes` (190,000; 170,943 measured on 2026-12-27): a template's document is not in it.
- The core gets nothing new; `docs/wiki/` stays as it is (`AGENTS.md`).
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-criteria-and-the-first-template.md` | opus | #1119 | The new criteria, and Blog as a file that opens as a new diagram (TP-01.2, in code) |
| 2 | `part-02-the-other-templates.md` | opus | #1120 | Online shop as the full demo, Team project tracker, Booking and School (TP-01.4, TP-01.5) |
| 3 | `part-03-the-start-page.md` | opus | #1121 | Tools and Templates in place of the design previews, in static mode and on `/draw` (TP-01.1 to TP-01.3, TP-01.6, IM-12.5) |
| 4 | `part-04-on-a-server.md` | opus | #1122 | Templates and tools on the dashboard, and the pull request ready (TP-01.7) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 Criteria and the first template (2026-12-27; CI on its commit is read by part 2)
- [ ] Part 2 The other templates
- [ ] Part 3 The start page
- [ ] Part 4 On a server

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/start-page-templates`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): a template is a `.dbts.json` file in the repository, laid out by hand or by `layout.auto` once and saved, not DBML that is read in the browser. Reason: groups, colors, notes, sample data and places are in the file, and it opens as any file does.
- D3 (2026-12-27, adviser): a template makes a diagram with a new id and saves it at once: in the browser's storage in static mode and on `/draw`, whatever Where to save says, and on a server in Personal or the chosen team as New diagram does. Reason: This device would ask for a folder first, and a template has to open with one click.
- D4 (2026-12-27, adviser): choosing a template again is the reset; there is no Reset command. Reason: the owner named templates as the other way, and a reset would throw changes away.
- D5 (2026-12-27, adviser): a diagram from a template is not the one that reopening the last diagram opens (PG-08.9) until something in it was changed. Reason: the owner's words are that a demo does not open automatically.
- D6 (2026-12-27, adviser): each card's drawing is made from the template's own places and colors by a script or a test, never drawn by hand. Reason: it cannot differ from the diagram.

## Handoff

- Done: part 1. The criteria TP-01.1 to TP-01.7 and IM-12.5 are written
  (`acceptance/07-platform.md`, `acceptance/03-import-export.md`), the
  decision is D28 in `04-decisions.md`, and the gallery is out of the plan
  docs. IM-12 is In progress again until IM-12.5 is ticked. Blog is a
  template: 9 tables, 49,220 bytes, 3,474 gzip, no error and no warning in
  Issues, no line through a table.
- Not run yet: the new Vitest tests
  (`create-diagram-from-template.test.ts`, `diagram-templates.test.ts`), and
  Blog's SQL on a database (TP-01.5, part 2). `bun run check` and
  `bun scripts/acceptance.ts` pass. CI on part 1's commit is still open: part
  2 reads its check runs first.
- Checked by the adviser on the criteria, the plan documents, the list, making a diagram from a template and the drawing of Blog were read; no fault found
- Left: parts 2 to 4.
- For part 2:
  - `~/prefetch/dbtablesketch/start-page-templates/` has the script the
    template was made with: `template-builder.ts` (writes the file into
    `files/`, prints Issues, overlaps and lines through a table or a note, and
    draws `out/<name>.svg`), `blog.ts` as the example, and `print-sql.ts
    <name>` (PostgreSQL only). Give each template an `idPrefix` of its own;
    `02` to `05` are free.
  - On PostgreSQL a column that counts by itself has `auto_increment: true`,
    which the export writes as `GENERATED BY DEFAULT AS IDENTITY`. The field
    `identity` is SQL Server's alone: with it the SQL has no identity and the
    sample rows fail. TP-01.4 says "a column that counts by itself" for this.
  - An enum's default is `{ "kind": "string" }`.
  - `diagram-templates.test.ts` goes over the list, so a new entry is tested
    (name, database, table count, the writer's exact text).
- For part 3: `createDiagramFromTemplate({ template, save, now })` returns the
  new id; `save` has the arguments of `StorageAdapter.save`. Name and line of
  a card are in `diagram-templates.ts`. The changelog line comes with part 3,
  when people can see the templates.
- For the adviser at the fold: TP-02 to TP-06 and WS-09 are in no phase any
  more, so `scripts/roadmap/sync.ts` leaves their issues alone; close them by
  hand (#224 to #228, #287).
- Decisions: D1 to D6.
- Files: `apps/web/src/lib/features/templates/`, `.prettierignore` (the
  template files are the writer's exact output), the plan docs.
- Open questions: none.
