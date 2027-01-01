# Part 2: Found by its words

## Goal

The page a person needs comes first.

## Read first

1. This plan's README and part 1's Handoff.
2. NV-12 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The order is given: titles, then headings, then text, at most five in all, from three characters on, upper and lower case the same. `NV-07.2`'s way of ignoring case is what the palette's diagrams use (`grep -rn "NV-07.2" apps/web/src`).
- What is typed may be several words. As one phrase hardly any question finds a page: every word has to be found in the page, and the whole phrase counts more than its words. Decide what equal results are ordered by (the docs' own order is a good last rule) and write it into Decisions.
- One page must not fill all five places with its headings: decide how many it may have.
- The piece of text that matched is cut at words, around the first place found, and is plain text: it never becomes HTML.
- On 2,000 tables the palette already searches at each letter. This search over about 200 KB should stay under 5 ms, which a unit test cannot promise on CI: measure it once and write it down.
- Decided by the adviser: a change of `docs/wiki/` alone does not start the `js` area. Look in `.github/workflows/ci.yml` that `acceptance` runs `scripts/user-docs-file.test.ts` and the app's Vitest tests on such a change, as part 1 says; when it does, take `appDocsPatterns` out of `scripts/ci/changes.ts` and its line out of `workflow-gates.test.ts`, in a commit of its own. When it does not, leave both and say so in Handoff.
- Your search tests read the real docs, so they run in `acceptance` for a docs change too: a page that somebody writes later can move an answer of the ten questions. Say in the test's failure which page came first.
- `performance` can fail on AI-03.4 "a text of 128,000 tokens": #1438 mends it. Do not change it and do not wait for it.
- Begin with the check runs of `8e800b63`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/docs-search/find-docs.ts` and its test (new).

1. **`findDocs(userDocs, typed)`** gives up to five `{ address, title, heading, excerpt, matched }`, a pure function.
2. **Ten questions** in the test, on the real file of the build: words as a person would type them, such as "export sql", "undo", "share a link", "backup", "postgres", "dark mode" only if the docs speak of it, "foreign key", "reset password", "shortcuts", "large", each with the page that has to come first. Take the ten from what the pages answer, not from their titles alone: at least four that no title has.
3. **Edges**: two characters find nothing, three do; spaces around; a word with an accent, a dot, a bracket or a backslash is a text and no pattern; nothing found is an empty list.

## Steps

1. `git pull` on `feat/docs-in-the-palette`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- NV-12.2 has a test that names it, on the real docs, with ten questions.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No question of the test was dropped because its page came second.
- Tick this part in README Status and rewrite README Handoff.
