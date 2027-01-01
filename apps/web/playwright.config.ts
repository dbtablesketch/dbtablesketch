// End-to-end tests against the built app, served under the GitHub Pages base path
// (12-phase-0.md, W8). Playwright runs on Node (.nvmrc); it does not support the Bun runtime.
import { defineConfig } from "@playwright/test";

import { desktopChrome, desktopEdge, hasEdge } from "./tests/desktop-chrome";
import { answeredStorageState } from "./tests/e2e/first-visit-answered";
import { filesOfChromiumAlone, otherBrowsers } from "./tests/other-browsers";

export const basePath = "/dbtablesketch/app";
// Parallel worktrees each pass their own E2E_PORT, so no run tests another worktree's build.
const port = Number(process.env.E2E_PORT ?? 4173);
/** Where the app is served, for spec files that set their own storage state. */
export const appOrigin = `http://localhost:${port}`;

/** The specs that open, save, link and merge files. */
const specsOfFiles = /[\\/](code-mode-files|(merge|open|saving)-[\w-]+)\.spec\.ts$/;
const specsOfParity = /design-parity[\w-]*\.spec\.ts$/;
const previewCommand = `bun run preview -- --port ${port} --strictPort`;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Every test runs on its own page with no setup shared across a file, so tests of one file may
  // run in different workers; CI's shards then split by test, not by file (ci.yml, e2e).
  fullyParallel: true,
  // Two browsers at most on a laptop, so parallel worktrees do not overload it; CI uses its default,
  // but one browser on Windows and macOS, where every browser has the system's one clipboard.
  workers: process.env.CI ? (process.platform === "linux" ? undefined : 1) : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/e2e-junit.xml" }]]
    : "list",
  use: {
    baseURL: appOrigin,
    trace: "retain-on-failure",
    // The worker's own tests are in tests/offline (playwright.offline.config.ts): requests that a
    // worker answers do not reach `page.route`, and its downloads would disturb the other tests.
    serviceWorkers: "block",
    // The first-visit question (PG-11.4) is answered, so only the tests about it meet it.
    storageState: answeredStorageState(appOrigin),
  },
  // Two projects so CI can shard the slow pixel comparisons apart from the rest (ci.yml, e2e);
  // a run without --project runs both. On Windows the specs of files run in Edge too (platforms.yml),
  // which also names another browser in E2E_BROWSER for the specs of the project app.
  projects: [
    {
      name: "app",
      testIgnore: specsOfParity,
      use: desktopChrome,
    },
    {
      name: "parity",
      testMatch: specsOfParity,
      use: desktopChrome,
    },
    ...(hasEdge ? [{ name: "edge", testMatch: specsOfFiles, use: desktopEdge }] : []),
    ...otherBrowsers.map((project) => ({
      ...project,
      testIgnore: [specsOfParity, ...filesOfChromiumAlone],
    })),
  ],
  webServer: {
    // platforms.yml builds the app once, on Linux, and hands it to every system.
    command:
      process.env.E2E_IS_BUILT === "true" ? previewCommand : `bun run build && ${previewCommand}`,
    url: `http://localhost:${port}${basePath}/`,
    // The design preview's tests need a build that has it, and only this setting gives a build one
    // (DR-08.6). The app as it is published is tested in website/tests/e2e/.
    env: { PUBLIC_BASE_PATH: basePath, PUBLIC_APP_CHANNEL: "dev", PUBLIC_DESIGN_PREVIEW: "true" },
    // Never reuse a server already on the port: it may be another worktree's build. A busy port
    // fails the run (--strictPort) instead.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
