# Part 3: Requests that are wrong, and the log

## Goal

A client that makes a mistake is told so in the protocol's own words, and the log stays clean.

## Read first

1. This plan's README and part 2's Handoff.
2. MC-01.4, MC-02.4 and MC-07.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The specification 2026-07-28, Streamable HTTP: headers, status codes and errors.
4. The files the Code section names.

## Known facts

- In 3.17.1 a request of the newest revision gets 404 for an unknown method and 400 for `-32020` and `-32022`, while one of the older revisions gets 200 with the error inside. MC-01.4 does not tell them apart: look at what the older specifications demand, and when 200 is right there, reword the criterion with a decision.
- A body that is no JSON is 400 with `-32700`; JSON that is no message `-32600`. A message says where the parser stopped, and can quote a piece of the body (`serde_json` names an unknown variant): try it.
- The answers 405, 406, 413 and 415 of `rmcp` are plain text. An `Accept` without `text/event-stream` is 406 there; the older clients of the wild send both.
- `rmcp` logs `received request payload` and `response message payload` at `trace`, and the client's info at `info`, with the target `rmcp`. `log_subscriber` is in `crates/dbtablesketch-server/src/logging.rs`; `tests/common/captured_logs.rs` reads the log in tests, and `tests/api_token_secrets.rs` is the pattern of a search for a marker.
- JSON nested very deep: `serde_json` stops at 128 levels, which is an error of the body and not of a tool.
- D9 is right, but MC-01.5 says "a request": reword it so that it names `POST` as what answers 403 `cross_origin`, and that `GET` and `DELETE` are told what they are told from anywhere and run nothing. Check `DELETE` against SV-04.13, which does look at it, so the words fit what the server does.
- D31 (`docs/plans/04-decisions.md`) still says that `rmcp` "fits AGPL-3.0": the project is under Apache-2.0 since 2026-12-30 (D38). Correct that half sentence while you are there.
- Hold your first push until the Rust jobs on the starting commit have ended (both databases): the tests of the door have never run. The browser jobs need not be waited for.
- Begin with the check runs of `3198ff8e`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/mcp/routes.rs`, `crates/dbtablesketch-server/src/features/mcp/wrong_requests.rs` (new, when the SDK's answers have to change), `crates/dbtablesketch-server/src/logging.rs`, `crates/dbtablesketch-server/tests/mcp_wrong_requests.rs`, `crates/dbtablesketch-server/tests/mcp_log.rs` (new).

1. **A table** of wrong requests for all three revisions: headers that contradict the body, that are missing, doubled or not text; unknown methods; bodies that are no JSON or no message; `GET`, `DELETE`, `PUT` with `Allow: POST`.
2. **What the SDK answers otherwise** is changed in front of it or behind it, never by a copy of its code.
3. **The log**: the target `rmcp` is held at `warn` whatever level is set, and at that level nothing of a request is in it. A call with a marker in the tool's name, an argument, a header and the client's name, at `trace`.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/mcp_wrong_requests.rs` names MC-01.4; `tests/mcp_log.rs` finds no marker.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No wrong request runs a tool, and none gets the app's page.
- Tick this part in README Status and rewrite README Handoff.
