# Part 4: The rest, and one reading of the whole

## Goal

No page is older than the app, and the first pages lead to the new ones.

## Read first

1. This plan's README and part 3's Handoff.
2. What is new since the last beta: `git diff v0.1.0-beta.3 develop -- CHANGELOG.md | grep '^+- '`.
3. This plan's Handoff.
4. `docs/plans/archive/docs-for-beta-3/README.md`, Handoff: how one reading of all pages was checked.
5. The files the Code section names.

## Known facts

- `self-hosting/binaries.md` goes (D3 above): `getting-started.md`, `index.md` and `backup-and-upgrade.md` link it, and its line is in `meta.json`. Upgrading a server that runs from an older file has to stay possible: `backup-and-upgrade.md` keeps the step without the link, for the betas that had files.
- `scripts/` and `website/lib/docs/` have tests that read some pages by name: `git grep -n binaries -- scripts website apps crates`.
- New for people since beta 3, beside parts 1 to 3: the photo of the avatar, the account menu, the Move tool and the pointers while presenting, the laser's size, an index on an expression in the Tables list, the start page in place of the last diagram, how far back a server can go.
- Part 1's Handoff (`git log -p` of the plan's README) names four pages for this part: the audit log, email, the roles table of teams, and `index.md`.
- A small fix of the app belongs to this part, in a commit of its own (`fix:[#281] ...`) with its tests and a line in `CHANGELOG.md`: `api-token-messages.ts` (`description`, `scopeHints.read`, a team's tokens) and the setting API for programs say that a program reads "what each of them is", though a token with Read also reads the whole schema. `git grep` the old words in `apps/web/tests` too.

## Code

Files: `docs/wiki/self-hosting/accounts-and-settings.md`, `users.md`, `binaries.md` (gone), `meta.json`, `backup-and-upgrade.md`, `docs/wiki/editor/canvas.md`, `indexes.md`, `saving.md`, `docs/wiki/getting-started.md`, `docs/wiki/index.md`, `README.md` when it names the files.

1. **What is new** in the page where one looks for it.
2. **The server files** leave the docs.
3. **The first pages** lead to `ai-and-programs/`.
4. **One reading** of everything against the app: words of buttons, links, steps that changed.
5. **The changelog** gets no line for the docs; the pull request says what changed.

## Steps

1. `git pull` on `docs/docs-for-beta-4`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Handoff lists the pages read and what was corrected.
- The site's tests and the link check pass in CI.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Each page of `ai-and-programs/` and `self-hosting/` is linked from another one.
- Nothing links `binaries.md`.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
