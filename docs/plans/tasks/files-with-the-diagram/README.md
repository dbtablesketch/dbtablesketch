# files-with-the-diagram Images and an HTML file that hold the diagram (#419)

Task A10 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it a picture of a diagram can be opened as the diagram again, and one HTML file opens the app with a diagram for somebody who has no account.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue files-with-the-diagram part N from docs/plans/tasks/files-with-the-diagram/README.md.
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
| Worktree | `worktrees/files-with-the-diagram` | 2026-12-30 |
| Branch | `feat/files-with-the-diagram` from `feat/docs-in-the-palette` (local) at `49a807fd` | 2026-12-30 |
| Commits | `<type>:[#419] summary` | 2026-12-30 |
| Pull request | none yet, see Local only below | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #419 (EX-13) and #420 (EX-14); part sub-issues #1465 to #1471 (label `part`) | 2026-12-30 |
| Criteria | EX-13.1 to EX-13.7, EX-14.1 to EX-14.6 (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/files-with-the-diagram`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#419] merge develop into feat/files-with-the-diagram"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/files-with-the-diagram/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task merges only once 0.5.0 is released (`docs/plans/03-feature-scope.md`): the last part marks the pull request ready and the adviser waits with the merge.
- What holds the diagram is the bytes the JSON export writes for the scope (EX-06.1), and nothing else: no second writer of a document.
- Whatever comes from a file is untrusted: sizes are checked before memory is taken, unpacking stops at the bound, nothing from it is drawn, parsed as HTML or put into an address unencoded.
- Only the export dialog's own writer puts a diagram into a picture. `rasterizeSvgLayers`, which draws thumbnails and share images, is never given one.
- The dialog is one component that the design preview and the editor share: the preview shows the option and the format first, and nothing waits for the owner's look.
- New code that only an export or an opened file needs is loaded with it, so `firstLoadGzipBytes` holds without a change of its budget.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed, no pull request is opened and no workflow is started until the adviser writes here that it is over. This goes before every other line about pushing, pulling, pull requests and CI in this plan and its parts. A part commits locally, runs the local checks, ticks itself in Status, names in Handoff each test that has not run, and ends. The last part writes the pull request's description to `~/prefetch/dbtablesketch/files-with-the-diagram/body.md`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-dialog-of-the-preview.md` | opus | #1465 | The option and the format in the export dialog of the design preview, and what a WebKit browser does with a page from the disk (EX-13.1's and EX-14.1's look) |
| 2 | `part-02-a-picture-that-holds-it.md` | opus | #1466 | The writer for PNG and SVG, in the editor (EX-13.1 to EX-13.3, EX-13.7) |
| 3 | `part-03-read-with-suspicion.md` | opus | #1467 | The reader for PNG and SVG with its refusals (EX-13.5, EX-13.6's reading half) |
| 4 | `part-04-opened-everywhere.md` | opus | #1468 | Open, drop and the server's Open a file take an image (EX-13.4, EX-13.6) |
| 5 | `part-05-one-html-file.md` | opus | #1469 | The writer of `<diagram>.dbts.html`, with its address and its safety (EX-14.1, EX-14.3, EX-14.6) |
| 6 | `part-06-from-the-disk-to-the-app.md` | opus | #1470 | The file goes to the app with the diagram, or says what to do (EX-14.2, EX-14.4) |
| 7 | `part-07-opened-in-the-app-and-ready.md` | opus | #1471 | The HTML file opened in the app itself, the texts, the keyboard, the pull request ready (EX-14.5) |

## Status

- [x] Plan drafted 2026-12-30.
- [ ] Part 1 In the dialog of the preview
- [ ] Part 2 A picture that holds it
- [ ] Part 3 Read with suspicion
- [ ] Part 4 Opened everywhere
- [ ] Part 5 One HTML file
- [ ] Part 6 From the disk to the app
- [ ] Part 7 Opened in the app, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/files-with-the-diagram`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): the picture is made first, by the browser as today, and the chunk or element is put into the finished file. Reason: the pixels are then the same with and without it by construction (EX-13.2).
- D3 (2026-12-30, adviser): PNG has one `iTXt` chunk before `IEND`, with the compression flag set and method 0 (zlib), which `CompressionStream("deflate")` writes; SVG has one element of our own namespace in `<metadata>` with the same bytes in base64. Reason: D33, and both are what the formats' own standards have for this.
- D4 (2026-12-30, adviser): an SVG is read by looking for that one element in the text, never by a parser of XML. Reason: entities that grow, scripts and outside images are then only letters (EX-13.6).
- D5 (2026-12-30, adviser): a file that holds a diagram becomes a new diagram through the way a snapshot link's document does (`copyDocument`), with an id of its own and no file handle. Reason: EX-13.4; Save never writes over the picture.
- D6 (2026-12-30, adviser): the bound of 64 MiB (EX-13.5) is for what is unpacked. The snapshot link keeps its own of 10 MiB.

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 7.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D6.
- Files: none yet.
- Open questions: none.
