# docs-in-the-palette The user docs in the command palette (#1263)

Task A9 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it a person who types a question's words into the command palette finds the page of the user docs that answers it, without a request that tells anybody what was typed.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue docs-in-the-palette part N from docs/plans/archive/docs-in-the-palette/README.md.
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
| Worktree | `worktrees/docs-in-the-palette` | 2026-12-30 |
| Branch | `feat/docs-in-the-palette` from `origin/develop` at `8fce031f`; each part pulls it first | 2026-12-30 |
| Commits | `<type>:[#1263] summary` | 2026-12-30 |
| Pull request | #1442 (draft; part 3 marks it ready) | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #1263 (NV-12); part sub-issues #1439 to #1441 (label `part`) | 2026-12-30 |
| Criteria | NV-12.1 to NV-12.4 (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/docs-in-the-palette`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1263] merge develop into feat/docs-in-the-palette"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/docs-in-the-palette/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task merges only once 0.5.0 is released (`docs/plans/03-feature-scope.md`): the last part marks the pull request ready and the adviser waits with the merge.
- The palette is one component that the real editor and the design preview share (`apps/web/src/lib/features/canvas-ui/command-palette.svelte`): both show the same docs, and nothing else about the palette changes, its order and limits neither.
- `docs/wiki/` stays as it is. When a page cannot be found by a fair question, the search is made better, not the page.
- Nothing that was typed goes into an address, a request, a log line or a stored value.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-one-file-of-the-docs.md` | opus | #1439 | A tested function from `docs/wiki/` to one file, in every build of the app, and its size (NV-12.1, NV-12.3's address half) |
| 2 | `part-02-found-by-its-words.md` | opus | #1440 | The search over the file, with ten questions (NV-12.2, the search half) |
| 3 | `part-03-in-the-palette.md` | opus | #1441 | The Help group in the palette of both editors, the one request, offline, the changelog (NV-12.2 to NV-12.4) |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 One file of the docs (2026-12-31; CI on its commit still open)
- [x] Part 2 Found by its words (2026-12-31; CI on its commit still open)
- [x] Part 3 In the palette, and ready (2026-12-31; the pull request is marked ready once every check has passed)

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/docs-in-the-palette`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): the build makes the file from the Markdown itself, with `mdast-util-from-markdown`, which the app has already, and not from the website's search index. Reason: D33; that index has the docs library's own form and is another site for a server.
- D3 (2026-12-30, adviser): the file is an asset of the build with a hash in its name, so a browser keeps it for good and a new version brings its own. Reason: NV-12.4's one request, and `offline-app` can keep it with the build's other files.
- D4 (2026-12-30, adviser): a file that cannot be loaded leaves the Help group out, with no message, and the next opening of the palette tries again. Reason: every other group still works, as it does when the list of diagrams cannot be read.
- D5 (2026-12-30, adviser): this branch has `feat/stable-and-beta-site` (#1437) merged into it, which is green and waits for 0.5.0. Reason: the address of the docs comes from its `siteAddress` (`apps/web/src/lib/app-info.ts`). It merges after that one; nothing of #1437 is changed here.
- D6 (2026-12-31, part 1): the types are in `user-docs.ts`, apart from the reader in `user-docs-file.ts`. Reason: the reader imports the file with `?url`, which only Vite's types know, and the script in `scripts/` takes the types too.
- D7 (2026-12-31, part 1): the build puts the file out by itself (`userDocsFile` in `apps/web/vite.config.ts`), beside the `?url` import. Reason: nothing imports the reader before part 3, and NV-12.1 asks for the file in every build. A tiny build showed that both give one file, not two.
- D8 (2026-12-31, part 2, asked by the adviser): a change of `docs/wiki/` alone does not start the `js` area; `appDocsPatterns` is gone from `scripts/ci/changes.ts`. Reason: the `acceptance` job has no condition, takes the WebAssembly modules from the `wasm` job, which has none either, and runs all of `./scripts` and every Vitest suite, so the tests of the docs' file and of the search meet each new page there.
- D9 (2026-12-31, part 2): the order of the results. Titles, headings, text; inside each the whole phrase before its words apart; in text then the page's description, then words in one line, one section, the whole page; at the end the docs' own order. A word found only inside another one comes after all of these, also when it is in a title or heading. Reason: "print" found "Laravel Blueprint" before the page that says how to print.
- D10 (2026-12-31, part 2): one page has two places at most, and its text is a result only when no title or heading of it has the words. Reason: five places should show at least three pages when there are as many.
- D11 (2026-12-31, part 2): every word has to be in the page, except small words of a question ("how do I", "a", "the"), which count only in the phrase. "dark mode", "light mode", "login" and "log in" are searched as "dark theme", "light theme" and "sign in", the docs' own names (`docsNames` in `find-docs.ts`). Reason: these are fair questions that the docs answer in other words, and `docs/wiki/` stays as it is.
- D12 (2026-12-31, part 3): Up and Down scroll the list to the active result. Reason: the Help group is the last one and its results have two lines, so the keyboard went on out of sight. It holds for every group; the order and the limits are as before.
- D13 (2026-12-31, part 3): after a page of the docs was opened the focus goes back to where it was, as after Escape; every other result leaves it where the result put it. Reason: the person comes back from the other tab to the same place.
- D14 (2026-12-31, part 3): the landing page's comparison has "The documentation in the command palette" with `mergedAfter("0.1.0-beta.4", ...)`. Reason: this merges only after the release of milestone 0.5.0, which is the next beta. When that release gets another number, the row takes it.

## Handoff

- Done: parts 1 to 3. The palette of both editors has a Help group below all others, from `findDocs`; Enter and a click open `siteAddress` + `address` in a new tab. `loadUserDocs()` in `load-user-docs.ts` keeps the file for the page (the function that fetches it is now `fetchUserDocs`), and the palette asks for it with the first letter, once in an opening.
- Criteria and their tests:
  - NV-12.1: `scripts/user-docs-file.test.ts`, `user-docs-file.test.ts`.
  - NV-12.2: `find-docs.test.ts` (the ten questions); `apps/web/tests/e2e/command-palette-docs.spec.ts` (last group, the text found, upper and lower case, two letters, keyboard to the last result, axe in both themes, below the diagrams); `apps/web/tests/server/command-palette-docs.spec.ts`.
  - NV-12.3: `website/tests/e2e/docs-addresses.spec.ts` (every address exists); both `command-palette-docs.spec.ts` (new tab at the heading; selection and undo stay, on the static build).
  - NV-12.4: `load-user-docs.test.ts`; both `command-palette-docs.spec.ts` (one request, to the app's own address, without what was typed, then offline; a file that fails once). `firstLoadGzipBytes` is unchanged and checked by the bundle's own check.
  - NV-12.5, which Base does not list: `command-palette-docs.spec.ts` in `tests/e2e` (HTML and a script in the docs show as text).
- Changed tests: those that count the palette's results leave out the Help group (`paletteOptions`), the 5,000 tables of `canvas-large-diagram.spec.ts` allow 35 results in place of 30 (five of the docs), and the palette's pixel comparison waits for the docs.
- CI: every check passed on `49a807fd` (68), the new tests at the first try. DS-02.2 needed a second try there, since a result of the docs can have the name of the action it clicks; it now looks only at the results above the Help group. RL-01.3 (`tables-link-suggestion.spec.ts`) needed one too; it does not open the palette. No test ran on the laptop.
- Left: the adviser merges once 0.5.0 is released and #1437 is merged (Rules, D5), and ticks the criteria.
- Decisions: D1 to D14.
- Files: part 3 `apps/web/src/lib/features/canvas-ui/command-palette.svelte`, `load-user-docs.ts` and its test, `en.ts` (`commandPalette`), `command-palette-docs-pages.ts` (the steps both specs share), both `command-palette-docs.spec.ts`, `website/lib/landing/feature-comparison.ts`, `CHANGELOG.md`.
- Open questions: none.
