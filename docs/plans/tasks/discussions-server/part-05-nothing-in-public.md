# Part 5: Nothing in public

## Goal

A visitor of a public diagram cannot find out that somebody talks about it.

## Read first

1. This plan's README and part 4's Handoff.
2. D27 in `docs/plans/04-decisions.md`, What a public visitor can learn.
3. DS-01.5, DS-07 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- The routes with a share id are plain routes in `features/sharing/routes.rs`, and the one of an embed in `features/embeds/routes.rs`: no table names them. `SHARE_ID_PATH_PREFIXES` has the prefixes; `/s/` and `/embed/` are pages, whose `ETag` and headers are made in `routes.rs`.
- `RuledRouter` is how a route without a line in a table stops the server and every test.
- `source_files_with(text)` finds source files that write a route by themselves.
- `tests/common/sharing_server.rs` and `team_server.rs` have a public diagram, an owner, a member and a guest.
- `live-editor` (#1213) runs beside this task and changes `features/live/` and `tests/live_*`: leave them alone.
- The pull request's title stays `feat:[#176] discuss a diagram on a server`; its description names what is still without a screen (`discussions-panel`, `discussion-badges`) and has no closing word for issue 176.
- Begin with the check runs of `5ec17cd6`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/sharing/public_routes.rs` (new: the table and its router), `crates/dbtablesketch-server/src/features/sharing/routes.rs`, `crates/dbtablesketch-server/src/features/embeds/routes.rs`, `crates/dbtablesketch-server/tests/discussions_in_public.rs`, `crates/dbtablesketch-server/tests/discussions_in_documents.rs` (new), `docs/plans/06-data-model.md`.

1. **A table of the public routes** (method, path) that these routers are built from, as `ROUTE_RULES` is; a route outside it stops the server, and a source test finds one written past it. No answer changes.
2. **DS-07.1**: every line of the table and the pages below `/s/` and `/embed/`, before and after 5 threads, a reply and a resolve: status, headers without `Date`, and body byte for byte. A line without a request in the test fails it. Leave a marked place for the mention of `discussions-live-and-mails`.
3. **DS-07.2**: the same with no session, a stranger's, a guest's and the owner's, compared with each other. A private embed needs its token: compare it before and after.
4. **DS-07.3**: every discussion route of a public diagram: 401 without a session, 404 for a stranger, one body with and without threads, and the same with the share id in place of the diagram's.
5. **DS-07.5**: `If-None-Match` still answers 304.
6. **DS-01.4 and DS-01.5 in Rust**: the diagram's `GET`, a tagged version, its list entry and its thumbnail are the same with 5 threads; a renamed object, by a `PUT` and by a batch, keeps its threads.
7. **The pull request's description**: what a person will notice is nothing, so no line in the changelog.

## Steps

1. `git pull` on `feat/discussions-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DS-07.1 to DS-07.3 and DS-07.5 have Rust tests on both databases; DS-01.4's and DS-01.5's Rust halves too.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look once more over the whole diff for a message's text or an email in an answer, a log line or an error.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
