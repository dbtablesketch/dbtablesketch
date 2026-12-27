# start-page-templates Tools and templates on the start page (#223)

The owner asked on 2026-12-27: the start page no longer shows the design previews; it shows the tools, so people know there are some, and five templates of common apps that open in the real editor. Nothing opens by itself, and choosing a template again gives it fresh. The planned gallery of 200 and more templates is dropped: five are enough, more would waste storage. It covers TP-01 (new wording) and IM-12.5.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue start-page-templates part N from docs/plans/archive/start-page-templates/README.md.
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
- [x] Part 2 The other templates (2026-12-27; CI on its commit is read by part 3)
- [x] Part 3 The start page (2026-12-27; CI on its commit is read by part 4)
- [x] Part 4 On a server (2026-12-27; every check passed on `a21ee007`)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/start-page-templates`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): a template is a `.dbts.json` file in the repository, laid out by hand or by `layout.auto` once and saved, not DBML that is read in the browser. Reason: groups, colors, notes, sample data and places are in the file, and it opens as any file does.
- D3 (2026-12-27, adviser): a template makes a diagram with a new id and saves it at once: in the browser's storage in static mode and on `/draw`, whatever Where to save says, and on a server in Personal or the chosen team as New diagram does. Reason: This device would ask for a folder first, and a template has to open with one click.
- D4 (2026-12-27, adviser): choosing a template again is the reset; there is no Reset command. Reason: the owner named templates as the other way, and a reset would throw changes away.
- D5 (2026-12-27, adviser): a diagram from a template is not the one that reopening the last diagram opens (PG-08.9) until something in it was changed. Reason: the owner's words are that a demo does not open automatically.
- D6 (2026-12-27, adviser): each card's drawing is made from the template's own places and colors by a script or a test, never drawn by hand. Reason: it cannot differ from the diagram.
- D7 (2026-12-27, part 3): `totalGzipBytes` goes from 860,000 to 890,000 (882,980 measured on the laptop). Reason: the five documents are 23 kB of it, and without their white space they would be only 3 kB smaller, still over the old budget. The first load stays within its own.
- D8 (2026-12-27, part 3): the ids of unchanged templates' diagrams are kept in the browser (`dbtablesketch.unchanged-template-diagrams`, under the place's own name), not in the document. Reason: a document that says it is a template would keep saying so in files, links and copies.
- D9 (2026-12-27, part 3): an unchanged template's diagram without a saved view opens whole, also below the 45% where fit to view stops (CV-17.1); Fit to view itself is as before. Reason: at 45% Online shop and Blog were cut off at both sides on a 1440 px screen.

## Handoff

- Done: all four parts. The dashboard has Templates: without a
  team one click makes the diagram in Personal; a person in a team gets
  `template-place-dialog.svelte` with Save in, the place shown chosen first
  (Personal on Shared with me). While the teams cannot be read nothing is made,
  and the next choice asks for them again. D5 holds on a server too, and Edit,
  Delete and adding a copy on a card count as a change or an end.
- Fixed: the saved diagrams' cards on a phone were wider than the page's column,
  in the browser's list and on the dashboard (`grid-cols-1`).
- Fixed first, from the check runs of `4c91ec9e`: `js` failed, since the check that
  a stable build has none of the design preview looked for Online shop, a template
  now. It looks for the list of samples and their comments instead
  (`scripts/design-preview-flag.ts`, run on the four real builds).
- Fixed from the checks of `d4ee2f6b`: axe found the templates' cards named by less
  than their text, so the name alone is the button now and covers the card; the five
  files had autosave off (`autosave_seconds: null`), which on a server never saves,
  and have 20 now, as a new diagram; the preview's Blog test opens it by its address.
- `dashboard-many-diagrams.spec.ts` scrolls to the list's end, not the page's, since
  the templates come after the list.
- New tests: `tests/server/dashboard-templates.spec.ts` (TP-01.1, TP-01.3, TP-01.7,
  IM-12.5) and the phone test with saved diagrams in `start-page-templates.spec.ts`.
- Sizes in the `js` job: first load 174,436 bytes (budget 190,000), all JavaScript
  883,013 (budget 890,000, D7).
- CI: all 62 checks passed on `a21ee007`, CodeQL too; the commit after it changes only
  this README. Nobody has looked at the dashboard's dialog in a browser: its tests and
  axe in both themes pass.
- Left: nothing in the plan; the adviser checks, merges and folds.
- For the adviser at the fold: TP-02 to TP-06 and WS-09 are in no phase any more, so
  `scripts/roadmap/sync.ts` leaves their issues alone; close them by hand (#224 to
  #228, #287). CV-17.1 names the exception for templates now (D9), its tick unchanged.
- After a change of a template: `cd apps/web && bun run build:template-drawings`, or
  `template-drawing.test.ts` fails.
- Decisions: D1 to D9.
- Files: `apps/web/src/lib/features/templates/template-place-dialog.svelte`,
  `features/dashboard/` (`dashboard-start-page.svelte`, `dashboard-page.svelte`),
  `apps/web/tests/server/dashboard-templates.spec.ts`.
- Open questions: none.
