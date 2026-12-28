# Part 2: The connection

## Goal

Messages go between the core and the server in order, and a lost connection is opened again by itself.

## Read first

1. This plan's README and part 1's Handoff.
2. Live editing (Phase 3) in `docs/plans/09-core-interface.md`, from The handshake on.
3. RT-04.5, RT-04.6, RT-04.10 and RT-07.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- Joining is a `GET` of the document (compressed) and then `join` with its revision; `ServerStorage` has the revision.
- The handshake's status is not told to a page: a refused one looks like a lost network. Three failed tries while the API answers mean that live editing is not available (RT-07.7).
- `live.receive` answers `not_applied` and fails with `conflict` or `internal` when the document has to be loaded again.
- 1009 and a refusal with `diagram_too_large` must not lead to sending the same batch again.
- `join` sends the app's version. `reload_needed` with an `app_version` means that the server has another one: the page has to be loaded again, and joining again would get the same answer for ever. Without the field only the diagram has to be loaded again (D27 of `live-code`).
- Names: `features/live/messages.rs` of the server writes `people` as an empty list and names nobody (D3).
- The 56 bytes more in the static first load are accepted by the adviser: they are the worker's start as a function of its own, and the budget has 13,749 bytes left. Do not work on them.
- `discussions-server` (#1202) runs beside this task and adds rows to `features/access/route_rules.rs` and requests to `tests/common/`: keep changes there small.
- Begin with the check runs of `8ffd9cba`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/live/live-connection.ts` (the port), `web-socket-connection.ts`, `live-session.svelte.ts` (the state of D5 and the traffic between core and connection), `fake-live-connection.ts` for tests, all new; `crates/dbtablesketch-server/src/features/live/messages.rs`, `live_diagram.rs`, `repository.rs` for `user_name`.

1. **The port**: `open(diagramId)`, `send(message)`, `close()`, and listeners for messages, opening and closing with a code.
2. **`LiveSession`**: load, `live.start`, `join`; what the core sends goes out in order; what comes in goes to the core one after another, never two at once.
3. **Coming back**: after 1 second, doubling to 30, at once when the browser says it is online; 1001, 1008, 1009, 1011, 4401, 4404 and 4408 each as `09-core-interface.md` says. A hidden tab goes on.
4. **Reload needed**: without waiting changes load the diagram again by itself; with some the state says so and part 7 asks. With an `app_version` the state says that the page is out of date, and nothing joins again; part 7 shows it.
5. **`user_name`** in `batch`, for the missing ones after `join` too, and null for a deleted account.
6. **Nothing is used by the editor yet.**

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Vitest tests with the fake socket and timer cover each close code, the times, a message in the middle of a reload and a batch sent again under its id; Rust tests cover `user_name`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No message's content is written to the browser's console.
- Tick this part in README Status and rewrite README Handoff.
