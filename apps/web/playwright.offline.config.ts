// The installed app and its worker (PG-18), with a server that each test stops and switches to
// another build (tests/offline/offline-app-test.ts), so there is no webServer. Build both versions
// first with `bun run build:offline-versions`. This is the only run that lets a page register a
// service worker. Playwright runs on Node (.nvmrc); it does not support the Bun runtime.
import { defineConfig } from "@playwright/test";

import { desktopChrome, desktopEdge, hasEdge } from "./tests/desktop-chrome";
import { otherBrowsers } from "./tests/other-browsers";

export default defineConfig({
  testDir: "tests/offline",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  // Two browsers at most on a laptop, as in playwright.config.ts; CI uses its default.
  workers: process.env.CI ? undefined : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/offline-app-junit.xml" }]]
    : "list",
  use: {
    trace: "retain-on-failure",
    serviceWorkers: "allow",
  },
  // Another browser, named in E2E_BROWSER, runs alone (platforms.yml).
  projects:
    otherBrowsers.length > 0
      ? otherBrowsers
      : [
          {
            name: "chromium",
            use: desktopChrome,
          },
          ...(hasEdge ? [{ name: "edge", use: desktopEdge }] : []),
        ],
});
