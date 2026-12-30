# Part 4: The two pages

## Goal

Everything the shown release's API and tools can do is on two pages, and nothing else.

## Read first

1. This plan's README and part 3's Handoff.
2. WS-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. The site map and Reference pages in `docs/plans/07-site.md`.
4. The files the Code section names.

## Known facts

- `website/app/api/search` is there already: the static search index of the docs at `/api/search`. The page `/api/` has to live beside it, and a file and a folder of one name do not go together on GitHub Pages: look at what the export writes before anything else, and write in Decisions what was chosen.
- The description is OpenAPI 3.1 with references inside of the file and the patch contract in it; long parts are folded, and still in the page for search and for the comparison.
- The site has light and dark themes and is read on phones: a wide example scrolls inside of its own box.
- Text of a description is text; the marks of code in it (backticks) may be shown as code, and nothing else is read as Markdown or HTML.
- Begin with the check runs of `65b71676`: the tests of part 3 run there for the first time. This handover commit is only local, so that the run goes on. Do not push before its website and scripts jobs have ended; build this part first, then look, fix what failed there in a commit of its own, and push once.
- `SITE_RELEASES_FIXTURE` with `releaseWithReferenceFiles` gives both pages their data; the live release has neither file, so a build without a fixture must end without the two pages and without an error (WS-08.3's half that part 5 finishes).
- The website's own agent text rules hold for `/mcp/`: Grok Build is the program's name, with the line that it was Cursor before (D6).
- Look at both pages in light and dark and at 390 px wide in a browser of the dev server, which is no test and may run here; stop the server afterwards.
- Begin with the check runs of `65b71676`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `website/app/(reference)/` or where the site's layout wants it (new: the two pages), `website/components/reference/` (new), `website/lib/reference/` (new: reading the description into what a page shows, with tests).

1. **A route**: method, path, scope, parameters, request, answers by status, error codes, one example with `curl`.
2. **A tool**: description, scope, arguments, error codes, in the file's order.
3. **The head**: which release, on one's own server only, how to send a token; on `/mcp/` the setup texts from the app's function.
4. **The comparison** both ways of the built pages with the files.
5. **HTML in a description** makes no element.

## Steps

1. `git pull` on `feat/mcp-setup-and-reference`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- WS-08.2, WS-08.4, WS-08.5 and WS-08.6 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No page has a form, a field or a script that sends something.
- Tick this part in README Status and rewrite README Handoff.
