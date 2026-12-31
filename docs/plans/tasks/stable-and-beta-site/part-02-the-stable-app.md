# Part 2: The app of a tag

## Goal

Two apps are on one origin and neither touches the other's data.

## Read first

1. This plan's README and part 1's Handoff.
2. WS-04.2 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The site, and D2 and D3 of this plan's README.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/storage/browser-database.ts` has the database's name and version, and a draft worker gets the name by message (`draft-worker-messages.ts`). `localStorage` and `sessionStorage` keys begin with `dbtablesketch.` or `dbtablesketch:` and are spread over about 15 files; channels (`file-transfer.ts`, `tab-lock.ts`) and locks have names too. Find them all: `git grep -nE '"dbtablesketch[.:-]' apps/web/src`.
- The clipboard (`apps/web/src/lib/commands/clipboard-actions.svelte.ts`, `storedCopyKey`) may be shared on purpose: a paste from one app into the other goes through the same reader as any text. Decide and write it down.
- The first-visit answer of the tests (`apps/web/tests/e2e/first-visit-answered.ts`) writes such keys.
- A tag's app needs that tag's own packages and WebAssembly: `bun install --frozen-lockfile` and `bun run build:wasm` in its worktree, with the Rust version and `wasm-bindgen` that tag pins. A build of a tag never changes, so CI can keep it in a cache by the tag's commit.
- The channel comes from `PUBLIC_APP_CHANNEL`; `stable` leaves the design preview out (`apps/web/vite.config.ts`). About gets commit and tag from git in the worktree.
- Begin with the check runs of `c00f30bc`: the tests of part 1 run there for the first time. This handover commit is only local, so that the run goes on. The queue is long: build this part first, look then, fix what failed in a commit of its own, and push once, after the jobs `js`, `website build` and `website e2e` of that run have ended.
- `proposals-panel` (#1431) is in the editor at the same time and will add stored names of its own: the lint or unit test of step 2 finds them when the two meet, so make its message say what to do.
- `apps/web/src/lib/features/api-tokens/agent-program-choice.ts` and the assistant's kept chats (`features/assistant/`, IndexedDB and Web Locks) are stored names since today.
- Touch in each file only the line with the stored name.
- A tag's own build is slow (Rust to WebAssembly): say in Handoff what it costs without the cache, once CI has run it, and where no stable tag exists nothing of it may run.
- Begin with the check runs of `c00f30bc`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `scripts/build-tagged-app.ts` and its test (new), `scripts/build-pages-site.ts`, `apps/web/src/lib/storage/storage-names.ts` and its test (new), every file with a stored name, `.github/workflows/website.yml`.

1. **`storageName(name)`** gives the name as it is, and for a build whose base path ends in `/next/app` one with `next` in it. Every stored name goes through it.
2. **A lint or a unit test** finds a stored name that does not.
3. **The app of a tag**: `git worktree add --detach` in a temporary folder, install, modules, build, copy out, remove the worktree also after a failure.
4. **The cache** in the workflow, by commit and base path.

## Steps

1. `git pull` on `feat/stable-and-beta-site`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A unit test compares the names of both builds: none in common but those the Handoff lists, and the names of `/app/` are the ones of today.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A person who has diagrams at `/app/` today finds them after this change: no stored name of that build changed.
- Tick this part in README Status and rewrite README Handoff.
