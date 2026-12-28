# Part 3: MCP, links and the site

## Goal

An agent can be connected in a minute, and a chat without a connection can still open a diagram.

## Read first

1. This plan's README and part 2's Handoff.
2. MC, AL and WS-08 in `docs/plans/02-feature-inventory.md` (`grep -n`).
3. Part 1's tokens and part 2's proposals.
4. `docs/plans/07-site.md`, WS-05 in the acceptance files.
5. The MCP specification of today and its page on authorization.
6. The files the Code section names.

## Known facts

- The inventory's transport and sign-in may be behind the specification: look at the newest one, at the official Rust SDK, its license and its size (the Docker image has a budget).
- Links with a schema in the part after `#` exist (`/draw#...`, the tools pages, `?driver=`); the website has an `llms.txt`.
- The Pages site has no server, so `/mcp` exists only on somebody's own; the anonymous tool only makes a link.
- `llms.txt` and the website name only what works today (owner): the criteria of AL-02 and WS-08 have to keep the pages out until the release that has the feature.
- Look the MCP specification and its Rust SDK up as they are today, with the date read: both change often, and D29 already found `utoipa` changed since the plan.
- Begin with the check runs of `768b3ccd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `docs/plans/acceptance/06-ai-api.md`, `docs/plans/acceptance/08-distribution-website.md`, `docs/plans/acceptance/README.md`, `docs/plans/04-decisions.md`, `07-site.md`.

1. **The transport**: sessions or none, origins, limits, what a client of an older version gets, tested with a real client in CI.
2. **Sign-in** by the tokens of part 1; decide whether OAuth is needed for the clients people use, and what stays for later.
3. **Tools**: each with its input, scope, answer, errors and length limit; text of a diagram is marked as data.
4. **The anonymous tool**: on or off by default, and why.
5. **Links and prompts**: length limits of real browsers, what opens, that nothing is saved without a person.
6. **WS-08**: the reference made from OpenAPI and the tool list, so that it cannot differ.

## Steps

1. `git pull` on `docs/phase-4-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-01 to MC-07, AL-01, AL-02 and WS-08 have criteria.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every tool has a criterion for the wrong scope and for a diagram one cannot see.
- Tick this part in README Status and rewrite README Handoff.
