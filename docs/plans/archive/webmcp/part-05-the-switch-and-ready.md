# Part 5: The switch, and ready

## Goal

Whoever does not want this turns it off once, and the task is whole.

## Read first

1. This plan's README and part 4's Handoff.
2. MC-08.1 and MC-08.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. SV-05.7 in `docs/plans/acceptance/07-platform.md`.
4. The files the Code section names.

## Known facts

- Preferences is the dialog behind the menu entry Preferences... (`grep -rn 'preferences' apps/web/src/lib/i18n/en.ts`), in the design preview too, which gets the switch first.
- `GET /api/instance/public` has a Rust test that compares its list of keys, and `api_open` is read in `closed_api.rs`. The admin may turn it off while pages are open: they see it when they are loaded again, which is enough.
- The shared view, the embed and a snapshot are pages of their own: none of them loads the tools, and a test says so.
- `#1332` (`api-reading`) waits for its last checks and is merged by the adviser. Before your last push look whether it is on develop (`git fetch && git log origin/develop --oneline -5`), then merge develop in; the checks that `gh pr ready` waits for should be those of a commit with develop in it. If it is not merged when you are done, say so in Handoff and wait for your checks all the same.
- `get-schema.ts` makes the mark with `crypto.randomUUID()`, which a browser has only in a secure context, and a server may run on plain `http`. The browser's API for tools should be missing there too, so that nothing calls it: look that up, and write it beside `newMark`; when it is not so, make the value with `crypto.getRandomValues`.
- `/d/<id>` pages in both builds, the switch and `api_open` decide before `load-agent-tools.ts` loads anything of the tools: a test should see that no file of them is asked for when it is off.
- For the fold, put into Handoff criterion by criterion which test proves it, MC-08.1 to MC-08.8, and what the owner has to do for the trial on the website.
- Begin with the check runs of `cb2f5116`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: the Preferences dialog and its preview, `apps/web/src/lib/features/agent-tools/`, `crates/dbtablesketch-server/src/features/instance/`, `apps/web/src/lib/server-api/`, `apps/web/tests/e2e/agent-tools-switch.spec.ts`, `apps/web/tests/server/agent-tools-whole.spec.ts` (new), `docs/plans/acceptance/`, `docs/plans/11-ui-architecture.md`, `docs/plans/04-decisions.md`, `CHANGELOG.md`.

1. **The switch**, on at first, kept in this browser; off, the open page takes its tools away at once.
2. **The admin's `api_open`** off: no tool for anybody, signed in or not.
3. **The whole way**: an agent opens a schema on the start page, reads it with ids, suggests a change by those ids, the person applies it, and reading again shows it. On both builds.
4. **The trial's token** as a build setting, empty by default, so that the website can have it once the owner has registered.
5. **The changelog**: what an agent in the browser can do, in which browser, that a person applies every change, and where to turn it off.
6. **The criteria** reworded for D-numbers of this plan, unticked.

## Steps

1. `git pull` on `feat/webmcp`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- MC-08.1 to MC-08.8 each have a test that names them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The sizes of the first load, all JavaScript and `export.wasm` are in Handoff.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
