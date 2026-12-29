# Part 5: What is new in the editor, and the whole

## Goal

A person who reads the docs from the first page to the last meets nothing wrong.

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/plans/archive/user-docs/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. `CHANGELOG.md`, `[Unreleased]` against the last beta: `git diff v0.1.0-beta.2 -- CHANGELOG.md`.
4. Every page of `docs/wiki/` once.
5. The files the Code section names.

## Known facts

- `editor/links-and-tools.md` has the tools pages; `/tools/ai-prompts` and Import of a patch came with #1285, if that is merged by now: look.
- `editor/export.md` lists the formats; PDF is under Image.
- The first page and `getting-started.md` say what the app is, for the site and for a server.

## Code

Files: `docs/wiki/index.md`, `docs/wiki/getting-started.md`, `docs/wiki/editor/` (`export.md`, `links-and-tools.md`, `import.md`, `canvas.md`, `large-diagrams.md`), others where the reading finds something, `website/` tests only when a page moved.

1. **New in the editor**: the start page's templates, the PDF, the prompts, Import of a patch, shift-click on a column.
2. **The first pages** name working together on a server, with links.
3. **One reading** of everything against the app: words of buttons, links, steps that changed.
4. **The changelog** gets no line for the docs; the pull request says what changed.

## Steps

1. `git pull` on `docs/docs-for-beta-3`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Handoff lists the pages read and what was corrected.
- The site's tests and the link check pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Each page of `working-together/` and `self-hosting/` is linked from another one.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
