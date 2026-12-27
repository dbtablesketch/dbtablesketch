# Part 2: The frame and the window

## Goal

A person signs in from the frame and sees the diagram there, and no other page can get the token.

## Read first

1. This plan's README and part 1's Handoff.
2. D24 in `docs/plans/04-decisions.md`, Private embeds, with its sources.
3. SH-05 and SH-03 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `embed-view.svelte`, `shared-diagram.svelte.ts` (the check every 30 seconds) and `shared-diagram-unopened.svelte` are the embed of a public diagram. `SharedDiagram` closes for good at `not_shared`; here a 401 leads back to Sign in, which can open the diagram again.
- The route `/embed/d/[diagramId]` stands beside `/embed/[shareId]`; SvelteKit takes the fixed segment first. Both load with `loadServerOnlyPage`.
- The server sends a signed-out visitor of `/connect-embed?...` to `/login?next=...`, and the login page goes on to `next` (`page-after-sign-in.ts`). `window.opener` stays through navigations of one window as long as no page sends a `Cross-Origin-Opener-Policy`; the server sends none.
- A browser opens a window only at once in a click: `window.open` comes before anything that waits.
- What a frame would keep in the browser stays in memory (`app.html`), since storage throws there when third-party cookies are blocked.
- `apps/web/tests/server/embedding-site.ts` serves another site's page on `localhost`, with the server on `127.0.0.1`; `sharing-embed.spec.ts` shows how it blocks storage.
- No other part builds the WASM modules here either: `bun run check` may stop at the four missing `./wasm-modules/...` files of `apps/web`. Build them only if you need the type check of `apps/web` to be sure of your code, one build at a time, then `cargo clean`.
- Begin with the check runs of `298ff364`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/routes/embed/d/[diagramId]/`, `apps/web/src/routes/connect-embed/`, `apps/web/src/lib/features/sharing/` (`private-embed-view.svelte`, `private-embed.svelte.ts`, `connect-embed.svelte.ts`, `embed-token-message.ts` new), `apps/web/src/lib/server-api/embed-client.ts`, `apps/web/src/lib/i18n/embed-messages.ts`, `apps/web/src/routes/design-preview/private-embed/[[state]]/`, `apps/web/tests/server/private-embed.spec.ts`.

1. **The preview first**: signed out, connecting, no access, the diagram shown, window blocked by the browser, and the window's own states; both themes, a frame 320 wide.
2. **The frame**: "Sign in to see this diagram." with Sign in, no name. Sign in opens `/connect-embed?diagram_id=<id>` as a small window. When the browser gives none, the frame says so.
3. **The window**: asks for a token at once, posts it to `window.opener` with its own origin as the target, and closes. Without access it says "You do not have access to this diagram." and stays; opened by itself, without an opener, it makes no token and says what it is for.
4. **The message** has a type of its own, the diagram's id and the token. The frame takes it only from its own origin, from the window it opened, for its own diagram.
5. **The diagram**: the read-only canvas with the bar of SH-03.2, whose Open in DBTableSketch leads to `/d/<id>`. The check runs as SH-03.6's: 401 goes back to Sign in, 404 says "You do not have access to this diagram.", another failure is tried again.
6. **Playwright** on another origin, with third-party cookies blocked: signed in, signed out through the login page, closed without signing in and tried again, access taken away, signed out meanwhile. One test opens `/connect-embed` from the other site's page and shows that it receives no message.

## Steps

1. `git pull` on `feat/private-embeds`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-05.3, SH-05.4's message and SH-05.6's messages have Playwright tests; the token is in no address and no storage, which a test reads.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of each preview state in both themes.
- The requests of the public embed are the same as before (SH-03.5's test).
- Tick this part in README Status and rewrite README Handoff.
