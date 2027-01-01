// End-to-end tests of the whole GitHub Pages site (12-phase-0.md, W9): the website and the app
// at /app/. By default they build the site with
// scripts/build-pages-site.ts and serve it the way Pages does; with SITE_URL they test the live
// site instead (the deploy job sets it after each deploy). Playwright runs on Node (.nvmrc).
import { defineConfig, devices } from "@playwright/test";

import { answeredInBothApps } from "./tests/e2e/first-visit-in-both-apps";

// Parallel worktrees each pass their own E2E_PORT, so no run tests another worktree's build.
const port = Number(process.env.E2E_PORT ?? 4174);
const liveSiteUrl = process.env.SITE_URL;
const siteUrl = new URL(liveSiteUrl ?? `http://127.0.0.1:${port}/`);

/** The site's base path, without a trailing slash: "" at the root of its own domain. */
export const basePath = siteUrl.pathname.replace(/\/+$/, "");

/** The site's origin: "http://127.0.0.1:4174" locally, the Pages host with SITE_URL. */
export const siteOrigin = siteUrl.origin;

// D2 of the download-page plan: website-only builds from fixture releases, each served on its own
// port and tested by its own project (scripts/build-fixture-sites.ts). A test tagged
// `@with-release` or `@without-release` runs only on that build; an untagged one runs on both.
// The live site has no fixture builds, so with SITE_URL these projects are left out. The builds
// with the descriptions of the API and the tools (WS-08) have spec files of their own.
const releaseSpecs =
  /(docs-one-version|download-page|install-with-ai|landing-self-host|landing-support|reference-absent|usage-question-absent)\.spec\.ts$/;
const referenceSpecs = /reference-pages\.spec\.ts$/;
const oneReferenceSpecs = /reference-one-file\.spec\.ts$/;
// The website with made-up IDs of the usage analytics (WS-11); Google is a stand-in there.
const usageSpecs = /usage-question\.spec\.ts$/;
// The whole site with a stable release at the root and the beta at /next/ (WS-04), apps included
// (scripts/build-versioned-fixture-site.ts).
const versionedSiteSpecs = /versioned-(docs|site)\.spec\.ts$/;
// Runs on that build, and on the site itself from the first stable release on (WS-04.4).
const bothVersionsSpecs = /both-versions\.spec\.ts$/;
const fixtureSpecs = [
  releaseSpecs,
  referenceSpecs,
  oneReferenceSpecs,
  versionedSiteSpecs,
  usageSpecs,
];
const fixtureSites = [
  {
    name: "with-release",
    folder: "out-with-release",
    port: port + 1,
    specs: releaseSpecs,
    skippedTag: /@without-release/,
  },
  {
    name: "without-release",
    folder: "out-without-release",
    port: port + 2,
    specs: releaseSpecs,
    skippedTag: /@with-release/,
  },
  { name: "with-reference", folder: "out-with-reference", port: port + 3, specs: referenceSpecs },
  {
    name: "with-one-reference",
    folder: "out-with-one-reference",
    port: port + 4,
    specs: oneReferenceSpecs,
  },
  {
    name: "versioned-site",
    folder: "out-versioned-site",
    port: port + 5,
    specs: [versionedSiteSpecs, bothVersionsSpecs],
    // Built by its own server's command, whose time limit it then has to itself.
    buildCommand: "bun scripts/build-versioned-fixture-site.ts",
  },
  {
    name: "with-usage-analytics",
    folder: "out-with-usage-analytics",
    port: port + 6,
    specs: usageSpecs,
  },
];

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Two browsers at most on a laptop, so parallel worktrees do not overload it; CI uses its default.
  workers: process.env.CI ? undefined : 2,
  retries: process.env.CI ? 1 : 0,
  // On CI the JUnit file's name places it in the website suite of scripts/acceptance.ts, as
  // performance-junit.xml does for the app's performance suite.
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/website-junit.xml" }]]
    : "list",
  use: {
    baseURL: siteUrl.origin,
    trace: "retain-on-failure",
    // The app's worker has its own tests (apps/web/playwright.offline.config.ts). Here it would answer
    // requests in the site's place.
    serviceWorkers: "block",
    // The app's first-visit question (PG-11.4) is answered, so it never covers the app's pages.
    storageState: answeredInBothApps(siteUrl.origin),
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: [/lighthouse\.spec\.ts$/, ...fixtureSpecs],
    },
    // WS-10.3 runs alone after every other test, so no other browser shares the CPU (D3).
    {
      name: "lighthouse",
      testMatch: /lighthouse\.spec\.ts$/,
      dependencies: ["chromium"],
    },
    ...(liveSiteUrl
      ? []
      : fixtureSites.map((fixtureSite) => ({
          name: fixtureSite.name,
          testMatch: fixtureSite.specs,
          grepInvert: "skippedTag" in fixtureSite ? fixtureSite.skippedTag : undefined,
          use: {
            ...devices["Desktop Chrome"],
            baseURL: `http://127.0.0.1:${fixtureSite.port}`,
            storageState: answeredInBothApps(`http://127.0.0.1:${fixtureSite.port}`),
          },
        }))),
  ],
  webServer: liveSiteUrl
    ? undefined
    : [
        {
          // The fixture sites first: every website build writes into the same .next and out.
          command: `bun scripts/build-fixture-sites.ts && bun ../scripts/build-pages-site.ts && bun scripts/serve-pages-site.ts out ${port} ${basePath}`,
          url: `${siteUrl.origin}${basePath}/`,
          env: { PAGES_BASE_PATH: basePath },
          // Never reuse a server already on the port: it may be another worktree's build.
          reuseExistingServer: false,
          timeout: 600_000,
        },
        ...fixtureSites.map((fixtureSite) => ({
          command: `${"buildCommand" in fixtureSite ? `${fixtureSite.buildCommand} && ` : ""}bun scripts/serve-pages-site.ts ${fixtureSite.folder} ${fixtureSite.port} ${basePath}`,
          env: { PAGES_BASE_PATH: basePath },
          url: `http://127.0.0.1:${fixtureSite.port}${basePath}/`,
          reuseExistingServer: false,
          timeout: 600_000,
        })),
      ],
});
