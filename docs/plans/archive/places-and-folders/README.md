# places-and-folders Folders, and moving a diagram (#104)

Server mode only (decision D24). The diagrams of a place, Personal or a team, are sorted into folders, and a diagram moves from one place to another without anybody keeping a right they should lose. It covers DM-02 and DM-06.4 to DM-06.7 in `docs/plans/acceptance/02-diagrams-and-storage.md`, and the halves of TM-01.8 and TM-05.4 in `05-sharing-teams.md` that waited for it.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue places-and-folders part N from docs/plans/archive/places-and-folders/README.md.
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
| Worktree | `worktrees/places-and-folders` | 2026-12-27 |
| Branch | `feat/places-and-folders` from `origin/develop` at `b3784911`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#104] summary` | 2026-12-27 |
| Pull request | #1181 (draft; part 4 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #104 (DM-02), with #113 (DM-06); part sub-issues #1177 to #1180 (label `part`) | 2026-12-27 |
| Criteria | DM-02.1 to DM-02.6, DM-06.4, DM-06.6, DM-06.7, TM-01.8, TM-05.4. DM-06.5 is built and tested here but for discussions; it is ticked after `discussions-panel` (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/places-and-folders`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#104] merge develop into feat/places-and-folders"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/places-and-folders/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A person who may not know that a diagram, a folder or a team exists gets the 404 `not_found` of an unknown id, byte for byte. No answer holds the name of a diagram the person cannot open.
- Every new route has its row in `ROUTE_RULES` or `TEAM_ROUTE_RULES`, its example request in the tests of the table, and names its events of the audit log (SV-12.1), with a sentence in `describe-audit-event.ts` for a new kind.
- SQL exists for SQLite and PostgreSQL; CI runs the repository tests on both, and a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`.
- The dashboard's design preview comes before the page, for the owner's look. The design preview of the canvas (`/d/online-shop`) stays as it is.
- `live-code` (#1174) runs beside this task: leave `features/live/` and `crates/dbtablesketch-core/` alone, and touch `state.rs` as little as possible. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- No assertion message of a test prints an id from a variable named after a person (CodeQL refuses it).
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-folders-on-the-server.md` | opus | #1177 | Making, renaming, deleting and listing folders, and putting a diagram into one (DM-02.1 to .3, DM-02.5) |
| 2 | `part-02-moving-on-the-server.md` | opus | #1178 | `PUT /api/diagrams/{diagram_id}/place`, all or nothing (DM-06.4 to DM-06.6, TM-05.4) |
| 3 | `part-03-folders-on-the-dashboard.md` | opus | #1179 | The preview, then the page: folders, their address, making, renaming and deleting them (DM-02.1, .4, .6) |
| 4 | `part-04-moving-on-the-page.md` | opus | #1180 | Move to folder and Move to, static mode without any of it, and the pull request ready (DM-02.3, DM-06.4, DM-06.5, DM-06.7, TM-01.8) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 Folders on the server (2026-12-27; its tests have not run yet, CI on the push is open)
- [x] Part 2 Moving on the server (2026-12-27; its tests have not run yet, CI on the push is open)
- [x] Part 3 Folders on the dashboard (2026-12-27; its tests have not run yet, CI on the push is open)
- [x] Part 4 Moving on the page (2026-12-28; the pull request is marked ready only after every check on its head commit has passed)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/places-and-folders`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): a team's folders are below `/api/teams/{team_id}/folders` (rows B1 and B2), a person's own at `/api/folders`. Reason: the table of team rights then covers them, and a person's own need no table.
- D3 (2026-12-27, adviser): names of folders are compared in Rust, trimmed and in lower case, while the place is locked. Reason: SQLite's `lower` knows only ASCII, and both databases have to agree.
- D4 (2026-12-27, adviser): a folder of a team shows its name to every member, also when they can open nothing in it. Reason: row B1 of the rights matrix.
- D5 (2026-12-27, adviser): a move writes one event into the log of each team it concerns, the one left and the one entered. Reason: an owner has to see what came and what went; a move between two personal places does not exist.
- D6 (2026-12-27, part 1): `PUT /api/diagrams/{diagram_id}/folder` without the field `folder_id` answers 400 `invalid_json`. Reason: read as null, a request that forgot it would take the diagram out of its folder.
- D7 (2026-12-27, part 2): a move keeps the favorites. Reason: a favorite is each person's own mark and shows nothing without a level; taking a grant away keeps it too, so both ways of losing access do the same.
- D8 (2026-12-27, part 2): the event `diagram_moved` tells only its direction, `into` or `out_of`, never the other place. Reason: who reads one team's log may not know that the other team exists.
- D9 (2026-12-27, part 2): the audit log calls a diagram it finds no name for "a diagram no longer in the team" instead of "Deleted diagram". Reason: after a move the older events of the team it left would say that it was deleted.
- D10 (2026-12-27, part 2): `/place` has the row `RightsRow::MoveOut` for a personal and a team's diagram. Reason: both need the level admin, and what they need beside it depends on where the diagram is, which `features/diagrams/place.rs` judges.
- D11 (2026-12-27, part 3): Favorites pressed inside a folder leaves it and shows the favorites of the whole place, and so does All diagrams with its diagrams; while a folder is open neither is pressed. The dashboard has no search of its own: Switch diagram and the command palette go on over the whole place, whichever folder is open. Reason: a person who searches does not know the folder.
- D12 (2026-12-27, part 3): not only New diagram but also a template and Make a copy put the diagram into the open folder when it goes into the same place. Reason: otherwise what was just made would be missing from the page. When the folder does not take it, a message says so and the diagram stays without a folder.
- D13 (2026-12-27, part 3): `/?folder=<id>` without a team names Personal, also when a team was used last. A folder that is gone, or is of another place, shows the place and goes off the address.
- D14 (2026-12-27, part 3): the page counts a folder's diagrams from the place's list, not from `diagram_count`. Reason: both hold what the person can open, and the count follows a deleted or added card at once. A folder with only diagrams they cannot open says "No diagrams you can open".
- D15 (2026-12-27, part 4): the dialog of a move starts with the first place left, and Move works only once the server has said who loses access there. Reason: the number belongs to one place, and a person should never confirm without it.
- D16 (2026-12-27, part 4): Diagram settings shows the diagram's place with Move to only to who may move it, read from the access list (`team_id`) and the person's teams when the dialog opens. When it cannot be read the settings work without it. A move from there is sent at once and is no part of Apply. Reason: the settings are an undo step of the document, and the place is not in it.
- D17 (2026-12-27, part 4): when a diagram that moved leaves the cards shown, the focus goes to the card that took its place, else to the place switcher. Reason: without it a keyboard starts again at the top of the page.
- D18 (2026-12-28, part 4): `totalGzipBytes` goes from 980,000 to 990,000. Reason: 981,960 measured on CI. Part 3 stood at 977,699, and part 4 adds 4,261 bytes for both menus, the dialog of a move, its requests and its preview; the dialog loads when it is first asked for, and the place in Diagram settings is not in the static build.

## Handoff

- Done: all four parts. Part 4: Move to folder and Move to in a card's menu, the place with Move to in Diagram settings, the dialog of a move, the preview of all but the settings, TM-01.8 with folders made through the API, and the changelog. The dialogs' pictures were looked at in both themes, at 1100 and at 360 wide. The place in Diagram settings is covered by its test on the server build; nobody has looked at a picture of it.
- CI of part 3 (`c4235feb`): every test job passed, so nothing of parts 2 and 3 had to be mended.
- CI of part 4's first push (`9c9686ab`): the Rust, PostgreSQL, unit and pixel tests passed. Three things were mended in the commit after it: the size of all JavaScript (D18), axe with two menus open, and axe on a button that was still fading in, which had passed on its second try.
- Watch: a submenu that opens by keyboard on a scrolled page needs `strategy="fixed"`, else the page jumps to the top; its height variable is `--bits-menu-content-available-height`. File > Switch diagram has the other name in its class, so its height has no bound; it lists 10 diagrams, and was left as it is.
- For the fold: DM-02.1 to DM-02.6, DM-06.4, DM-06.6, DM-06.7, TM-01.8 and TM-05.4 have their tests. DM-06.5 stays unticked until `discussions-panel`, which has to show that a move keeps the discussions (DS-06.7).
- Left: the merge and the fold, by the adviser.
- Decisions: D1 to D18.
- Files: `apps/web/src/lib/features/diagrams/` (`move-diagram-dialog.svelte`, `move-diagram-state.svelte.ts`, `move-targets.ts`, `diagram-place-field.svelte`), `features/dashboard/card-moves.svelte.ts`, `server-api/diagram-place-client.ts`, `i18n/move-diagram-messages.ts`.
- Open questions: none.
