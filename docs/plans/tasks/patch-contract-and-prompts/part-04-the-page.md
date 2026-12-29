# Part 4: The page

## Goal

Copy, paste into a chat, click the answer's link: a diagram.

## Read first

1. This plan's README and part 3's Handoff.
2. AL-01 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. IM-12 and TL-01 in `docs/plans/acceptance/03-import-export.md` (the tools pages).
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/tools/tool-pages.ts` names the tools pages; `/tools` and the start page list them, and the preview has them at `/design-preview/tools`. What else reads `toolPageNames`: the website's sitemap, Pages deep links (PG-10) and the size check (`grep -rn`).
- The Import dialog takes SQL and DBML pasted as text. Whether it takes a patch: look. If not, a pasted patch in a code block has to be read there (AL-01.4), without the fences.
- On a server's `/` signed in, a link opens a draft that the first Save creates (PG-04.4).
- For part 4, from the adviser: Import has to take a patch (AL-01.4). Read it with `readLinkChanges`, the one reader of a patch, so version, unknown fields and refusals say the same as a link; take off one pair of code fences around it first. Run it with `patch.apply`, in the app alone: `core.wasm` has 148 bytes left, so change no Rust.
- Into a new, empty diagram it gives what the link gives, places included. Into one that has objects it only adds: one undo step, ids made anew as `patch.apply` does, no object that was there is changed, and `diagram.update`, `settings.update` and `dialect.change` are not applied without the person having been told. Look at what the dialog does with SQL there and do the same where it fits; write what you chose as a decision.
- Raise `totalGzipBytes` for the page by the file's own rule (measured, plus about 10%, rounded up), with the numbers here. `discussions-live-and-mails` raises it too: whichever merges second takes the higher of the two and measures again.
- Hold your first push until the jobs on `6247a1cd` have ended; the tests of the prompts first run there.
- Begin with the check runs of `6247a1cd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/tools/ai-prompts-page.svelte` (new), `tool-pages.ts`, `apps/web/src/routes/tools/ai-prompts/`, the preview's tools route, `apps/web/src/lib/i18n/` (the tools' messages), `apps/web/src/lib/features/canvas-ui/import-dialog/` when a patch is not read there yet, `apps/web/tests/e2e/tools-ai-prompts.spec.ts`, `apps/web/tests/server/tools-ai-prompts.spec.ts` (new).

1. **The page**: the two kinds, a dialect, the prompt as shown text, Copy with a sentence that it worked; below it the way for a long answer: paste it into Import.
2. **The address** in the prompt is the one of the app that shows it.
3. **Paste into Import** gives the same diagram as the link.
4. **Nothing is saved** by opening a link, on both builds; a link of another kind or with two parts opens nothing.
5. **Keyboard and axe**, light and dark; no file of the page in what the editor loads.

## Steps

1. `git pull` on `feat/patch-contract-and-prompts`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AL-01.1 and AL-01.4 to AL-01.6 have Playwright tests on both builds.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The size of all JavaScript is in Handoff.
- Tick this part in README Status and rewrite README Handoff.
