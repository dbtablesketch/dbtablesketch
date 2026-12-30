# docs-in-the-palette The user docs in the command palette (#1263)

Task A9 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it a person who types a question's words into the command palette finds the page of the user docs that answers it, without a request that tells anybody what was typed.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue docs-in-the-palette part N from docs/plans/tasks/docs-in-the-palette/README.md.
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
- [ ] Part 3 In the palette, and ready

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

## Handoff

- Done: parts 1 and 2. Part 2 is `findDocs(userDocs, typed)` in `apps/web/src/lib/features/docs-search/find-docs.ts`, a pure function that gives up to five `{ address, title, heading, excerpt, matched }`, the best first, and an empty list below three characters or when nothing is found.
- CI: open. When part 2 pushed, no job of part 1's commit (`8e800b63`) had failed, but `js`, `acceptance`, the e2e shards, `performance` and the website's tests had not run, and the push cancelled what was left. So no test of part 1 or 2 has run yet: `scripts/user-docs-file.test.ts`, `scripts/ci/workflow-gates.test.ts`, `user-docs-file.test.ts` and `find-docs.test.ts` in `apps/web/src/lib/features/docs-search/`, `website/tests/e2e/docs-addresses.spec.ts`. Part 3 begins with the check runs of part 2's head commit. `performance` can fail on AI-03.4, which #1438 mends.
- Checked on the laptop: Prettier and ESLint on the changed files, and the types of the scripts. The app's types show 5 errors, all about the WebAssembly modules, which are not built in this worktree. A small script outside the repository ran the ten questions on the real docs and most of the edge cases, all with the answers the tests expect.
- Speed, measured once on the laptop with Bun: 0.2 to 0.4 ms for each of the ten questions on the real file, far below 5 ms.
- The ten questions (NV-12.2) and the page each finds first: "export sql" export, "how do I undo?" selecting-and-editing, "share a link" snapshot-links, "backup" backup-and-upgrade, "postgres" database, "dark mode" getting-started, "foreign key" relationships, "reset password" accounts-and-settings, "shortcuts" keyboard-shortcuts, "print" docs-view. Only "backup" and "shortcuts" are found by a title. A failure names all the addresses that were found.
- "share a link" finds the snapshot links first and the public links fourth: the description of the first has both words with its title, and the page of public links says "share" only in its text. "large", from the part file's list, finds large-diagrams first and is not among the ten.
- Checked by the adviser on 2026-12-31: the commits of part 2 read against NV-12.2; nothing was found. No test of parts 1 and 2 had run to its end by then.
- Left: part 3.
- For part 3: `address` is below `siteAddress` and already has `#` and the heading's id when there is one; it is different for each result, so it can be the entry's key. `heading` is null when the result is the page. `matched` says where the words were found: `"title"`, `"heading"` or `"text"`. `excerpt` is one line of plain text, at most 122 characters, with "…" where it was cut; it can look like HTML (the page of embeds has an `<iframe>` in its text) and must be shown as text. Give `findDocs` what was typed as it is: it trims and ignores case itself. The palette's own filter on `entry.label` must not run over the docs' entries.
- For part 3: `loadUserDocs()` keeps nothing, so the one request and the new try after a failure (D4) are the palette's to hold. The server's build has the file, but no test has seen it there yet: the test on both builds is part 3's.
- Size of the docs' file on 2026-12-31: 198,556 bytes, 61,854 with gzip; a test holds both plus 25%.
- Decisions: D1 to D11.
- Files: part 2 `apps/web/src/lib/features/docs-search/find-docs.ts` and its test, `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`.
- Open questions: none.
