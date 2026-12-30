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
- [ ] Part 2 Found by its words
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

## Handoff

- Done: part 1. `readUserDocs(wikiFolder)` in `scripts/user-docs-file.ts` gives all 40 pages in the order of the sidebar. The app's Vite config writes them to `apps/web/src/lib/features/docs-search/user-docs.generated.json` (ignored by git) for the build, the dev server and Vitest, and a build puts it out as `_app/immutable/assets/user-docs.generated.<hash>.json`. `loadUserDocs()` fetches it and rejects when it cannot. `.dockerignore` lets `docs/wiki` in, and a build without that folder stops.
- Size on 2026-12-31: 198,556 bytes, 61,854 with gzip. A test holds both plus 25%. Reading the docs took about 150 ms on the laptop, at each start of Vite.
- CI: open on part 1's commit. No test of this part has run yet: `scripts/user-docs-file.test.ts`, `scripts/ci/workflow-gates.test.ts` (one new test), `apps/web/src/lib/features/docs-search/user-docs-file.test.ts`, `website/tests/e2e/docs-addresses.spec.ts`. No build of the app or the image was made here either. Run here and clean: Prettier and ESLint on the changed files, and the types of the scripts and the website. The app's types showed only errors about the WebAssembly modules, for which this worktree had an old copy. The commit before had no failed job, only cancelled ones.
- Checked by the adviser on the commit, Status, Handoff and code of part 1 (`8e800b63`), 2026-12-31: nothing to change; its CI had not run yet.
- Left: parts 2 and 3.
- For part 2: a page is `{ address, title, description, sections: [{ heading, slug, text }] }`. `address` is below `siteAddress` (`docs/editor/canvas/`), so a heading opens at `siteAddress + address + "#" + slug`. Text before the first heading has `heading` and `slug` null. In `text` each paragraph, list item, table row and line of code is on a line of its own, so cut or join at `\n` for an excerpt; a table's header row is in it ("From Command"). The pages are in the docs' order, ready for the last rule between equal results. In a test, read the generated file as `user-docs-file.test.ts` does.
- For part 3: `loadUserDocs()` keeps nothing, so the one request and the new try after a failure (D4) are the palette's to hold. The server's build has the file, but no test has seen it there yet: the test on both builds is part 3's.
- For the adviser: a change of `docs/wiki/` alone now starts the `js` area as the part file says, which is the `js` job, nine e2e shards, the server e2e build with its shards, and the `sql` jobs. The `acceptance` job already runs every script and Vitest test on each change, and the site's build runs for the wiki too, so this part's tests met a new page without it. Taking `appDocsPatterns` out of `scripts/ci/changes.ts` (and its line in `workflow-gates.test.ts`) would save those jobs.
- Decisions: D1 to D7.
- Files: the ones above, `apps/web/src/lib/features/docs-search/user-docs.ts`, `scripts/ci/changes.ts`, `package.json` (the Markdown parser, its tables and `github-slugger` for the scripts, in the versions that were installed already).
- Open questions: none.
