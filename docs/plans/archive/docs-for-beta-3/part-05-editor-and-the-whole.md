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
- Mend the two wordings of the app that Handoff names, in a commit of their own (`fix:[#281] ...`, with a line in `CHANGELOG.md`): `adminCannotDeleteAccount` in `en.ts` says that the last admin cannot delete their account and that somebody else has to be made an admin first, as the menu under Users does; `unavailable` in `live-messages.ts` says what happens when only this person has no live connection. Search the tests (`apps/web/tests/`, unit tests too), RT-07.7 and the pages of `docs/wiki/` for the old words, and change them with it.
- `getting-started.md` names the self-hosting pages a new server needs next (email, users); it does not have to list every page.
- `patch-contract-and-prompts` (#1285) is pushed and waits for its checks. When it is in `develop` by the time you write "New in the editor", merge develop and describe it as what works; when not, leave it out and say so in Handoff.
- Hold `gh pr ready` until every check on the head commit has passed.
- Begin with the check runs of `84761ea0`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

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
