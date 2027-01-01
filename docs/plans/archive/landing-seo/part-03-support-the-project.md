# Part 3: Support the project

## Goal

Somebody who wants to pay for the domain and the development finds how, and nobody finds a link that leads nowhere.

## Read first

1. This plan's README and part 2's Handoff.
2. `website/components/landing/open-source-section.tsx`, `website/components/site-footer.tsx` and `website/lib/community-links.ts`.
3. The files the Code section names.

## Known facts

- The owner has no account that takes money yet, and decides which one. So the address is empty for now and nothing shows.
- Every feature stays free for everybody: no plans, limits or gating (AGENTS.md). Support buys nothing, and the block says so.
- Nothing about it in the editor and in Self-Hosted (adviser, 2027-01-01; the owner may change it).
Opening an account is the owner's and may take weeks: nothing in this part waits for it. The owner keeps the repository under the personal account for now.

## Code

- `website/lib/community-links.ts`: `supportAddressOf(value: string | undefined): string | null` takes an `https:` address and nothing else; `supportAddress = supportAddressOf(process.env.NEXT_PUBLIC_SUPPORT_ADDRESS)`. `website.yml` hands over the repository's variable `SUPPORT_ADDRESS` in the way it does `GOOGLE_ANALYTICS_ID`.
- `website/components/landing/support-block.tsx`, `SupportBlock({ address })`: inside `OpenSourceSection`, under its facts: a heading `Support the project`, two sentences (what money pays for: the domain and the time for development; every feature stays free either way) and a button `Support DBTableSketch`. Renders nothing for null. No picture, no counter, no popup.
- `site-footer.tsx`: `Support the project` under Community, only with an address.
- `.github/FUNDING.yml` is written when the address is there and not in this part: GitHub shows its button from the file alone. Say in Handoff which line it needs (`custom: [...]`, or `open_collective: ...`).
- `README.md`: nothing until there is an address; write the line for it into Handoff.
- Tests: unit tests of `supportAddressOf`; the block and the footer link with an address and without one, by the way the site's fixtures build (`website/scripts/build-fixture-sites.ts`) or a unit test of what is rendered, whichever needs no further build.

## Steps

1. `git pull` on `feat/landing-seo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Without the variable the page is the same as before
- With one the block and the footer lead to it
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
