# Part 4: The assistant

## Goal

Somebody can ask for a schema or a review, sees what would change, and nothing leaves the server unless the admin turned it on.

## Read first

1. This plan's README and part 3's Handoff.
2. AI in `docs/plans/02-feature-inventory.md` (`grep -n`), D8 in `docs/plans/04-decisions.md`, the row of the AI assistant in the table of modes in `docs/plans/03-feature-scope.md`.
3. Part 2's patch and diff.
4. The API documentation of today of both kinds of provider: streaming, tools, structured answers, errors.
5. The files the Code section names.

## Known facts

- The owner decided D8: a trait with OpenAI-compatible and Anthropic implementations, endpoint and key by the instance admin, off by default, a fake provider in the tests.
- Secrets of the instance are encrypted and never answered back (SV-11, TM-08); an endpoint set by the admin may be on the local network, which is wanted here and has to be the admin's choice alone.
- For static mode the scope names the user's own key in the browser: decide whether 1.0.0 has it, by what the providers allow from a browser and by what a key in the browser risks.
- Everybody with a diagram open sees changes at once (D26): applying is one undo step of the person who asked.
- The assistant's answer is a patch of AL-03 and is seen in PR-03's drawing; it is no proposal: it belongs to the person who asked, and applying it is their own undo step. The operations a proposal refuses should be refused here too unless there is a reason, so that one contract holds everywhere.
- The provider's key is the instance's secret, encrypted as the mail password is (SV-11); no page, log or error shows it, and no request to the provider names a person, an email or a team.
- On a live diagram the answer comes to a document that others changed meanwhile: what the person saw is what is applied (D30's digest), or it says so.
- Begin with the check runs of `edf2ee94`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `docs/plans/acceptance/06-ai-api.md`, `docs/plans/acceptance/README.md`, `docs/plans/04-decisions.md`, `11-ui-architecture.md`, `10-architecture.md` (the port).

1. **Turning it on**: the admin's page, a test request, what is sent to whom, said to the person before the first message; without it no trace in the interface.
2. **The panel**: messages, streaming, stop, again, history in the browser, by keyboard and screen reader.
3. **What it does**: generate, add, review, explain, refactor, each as a patch with a diff that a person applies; batches of a large schema; what an answer that is no valid patch becomes.
4. **Quality** is not testable with a fake provider: say what the tests prove (the request, the parsing, the apply) and what a person looks at before the release.
5. **Take to your AI** (AI-10), which needs no provider and works in static mode too.
6. **Costs and failures**: limits, timeouts, an ended key, a provider that is away.

## Steps

1. `git pull` on `docs/phase-4-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-01 to AI-11 have criteria.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No criterion lets text in a diagram or an answer do anything without a click.
- Tick this part in README Status and rewrite README Handoff.
