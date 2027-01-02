// What the published site really sends to Google (WS-11.5), by hand and in no CI job: it needs the
// real IDs and the imported container, and each run is counted as a visit. Playwright runs on Node
// (.nvmrc). See docs/plans/07-site.md, Usage analytics.
//
//     ANALYTICS_SITE_URL=https://dbtablesketch.com/ bun run check:live-analytics
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/live-analytics",
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: "list",
  use: {
    trace: "off",
    // A request that a worker answers is not seen by the test.
    serviceWorkers: "block",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
