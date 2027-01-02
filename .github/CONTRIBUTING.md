# Contributing to DBTableSketch

Thanks for helping. DBTableSketch gets better by what people report and ask for, so that is what we take:

| You have | Where it goes |
| --- | --- |
| A bug | [The bug report form](https://github.com/dbtablesketch/dbtablesketch/issues/new/choose) |
| A feature you miss | [The feature request form](https://github.com/dbtablesketch/dbtablesketch/issues/new/choose), or [Ideas](https://github.com/dbtablesketch/dbtablesketch/discussions/categories/ideas) when you want to talk about it first |
| A security problem | [A private report](https://github.com/dbtablesketch/dbtablesketch/security/advisories/new), never a public issue ([security policy](SECURITY.md)) |
| Docs that are wrong or unclear | [The docs form](https://github.com/dbtablesketch/dbtablesketch/issues/new/choose) |
| A question | [Q&A](https://github.com/dbtablesketch/dbtablesketch/discussions/categories/q-a) |

Everybody who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

## A good report

- **What you did, what you expected and what happened.** The smallest schema that shows it helps most.
- **Where:** the app on the website or your own server, the version from **Help > About**, and your browser.
- **For a feature:** what you want to get done, not only how it should look.
- **If you know the cause,** say where the mistake is and what would be right.
- **One thing in each issue.** Look first whether somebody has reported it, and add to that one.
- **No secrets:** no passwords, tokens, connection strings or real customer data.

Every planned feature is an issue with an ID in its title, for example `(TB-11)`, grouped by [milestone](https://github.com/dbtablesketch/dbtablesketch/milestones). The [project board](https://github.com/orgs/dbtablesketch/projects/1) shows what is being built, what comes next and what is done. A thumbs up there tells us that you want it too.

## Build it yourself

The code is yours to read, build, change and share under the [Apache License 2.0](../LICENSE).

You need:

- [Bun](https://bun.sh) (version in `package.json` under `packageManager`) for all JavaScript and TypeScript: packages, scripts, linting and tests. Do not add npm, pnpm or yarn lockfiles.
- [Rust](https://www.rust-lang.org/) through [rustup](https://rustup.rs); the toolchain pinned in `rust-toolchain.toml` installs itself on first use.
- [Node](https://nodejs.org) only for tools that cannot run on Bun (the Playwright end-to-end tests), at the version in `.nvmrc` (`nvm use`).

Then:

```bash
bun install          # JavaScript dependencies
bun run check        # formatting, lint and type checks
bun run test         # script tests
cargo test           # Rust tests
cargo clippy --all-targets -- -D warnings

# end-to-end tests of the app (Node from .nvmrc)
cd apps/web && nvm use
bunx playwright install chromium   # first time only
bun run test:e2e

# end-to-end tests of the whole GitHub Pages site: website and app under /dbtablesketch/
cd website && nvm use && bun run test:e2e
```

The end-to-end tests serve their build on port 4173 (app) and 4174 (site). When more than one worktree runs them, give each its own port with `E2E_PORT` (for example `E2E_PORT=4175 bun run test:e2e`); a port already in use fails the run instead of testing another worktree's build.

Run the app locally with `bun run --filter @dbtablesketch/web dev`. The app has the editor's design preview on a sample diagram at `/d/online-shop` (no page links to it). Only `bun run dev` and a build with `PUBLIC_DESIGN_PREVIEW=true` have it (never one of the stable channel), which CI sets for the builds whose tests open it; `bun scripts/design-preview-flag.ts` checks both ways. Run the website (Next.js with Fumadocs) with `bun run --filter @dbtablesketch/website dev`, then open http://localhost:5190/. The user docs live in `docs/wiki/`; the website copies them in before every build. To see the built site as GitHub Pages serves it, with the app at `/app/`, run `PAGES_BASE_PATH=/dbtablesketch bun scripts/build-pages-site.ts`, then `bun run --filter @dbtablesketch/website preview` and open http://127.0.0.1:4174/dbtablesketch/.

How the project is planned and built is in [docs/plans](../docs/plans/README.md), and the rules for its code are in [AGENTS.md](../AGENTS.md).
