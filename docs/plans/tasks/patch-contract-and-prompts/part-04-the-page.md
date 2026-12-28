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
