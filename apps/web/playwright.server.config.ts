// Playwright against the real `dbtablesketch` binary serving the app's server build (decision D2
// of docs/plans/tasks/server-accounts/). No webServer: every test starts its own binary on a free
// port with a fresh data folder (tests/server/server-fixture.ts), since setup changes an instance
// for good. Before a run, build the app with `bun run build:server` and the binary with
// `cargo build -p dbtablesketch-server --locked`; the debug binary reads apps/web/build from disk.
// Playwright runs on Node (.nvmrc); it does not support the Bun runtime.
import { readdirSync, readFileSync } from "node:fs";

import { defineConfig } from "@playwright/test";

import { desktopChrome } from "./tests/desktop-chrome";

const specFolder = new URL("tests/server/", import.meta.url);
/** Windows and macOS have one clipboard for every browser; on Linux each has its own. */
const hasSharedClipboard = process.platform !== "linux";
/** The specs that copy or paste, by what they say: one of them runs at a time there. */
const specsWithClipboard = readdirSync(specFolder)
  .filter((fileName) => fileName.endsWith(".spec.ts"))
  .filter((fileName) =>
    /clipboard|\bcop(y|ies|ied)\b|snapshot link|ControlOrMeta\+[cxv]"/i.test(
      readFileSync(new URL(fileName, specFolder), "utf8"),
    ),
  )
  .map((fileName) => `**/${fileName}`);

export default defineConfig({
  testDir: "tests/server",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  // Two browsers at most on a laptop, as in playwright.config.ts; CI uses its default, which is one
  // on a Mac, where the tests are more than one browser gets done (platforms-server.yml).
  workers: process.env.CI && process.platform === "linux" ? undefined : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/server-e2e-junit.xml" }]]
    : "list",
  use: {
    trace: "retain-on-failure",
    // A server's app has no worker (PG-18.1); tests/server/no-app-manifest.spec.ts allows one and finds none.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: hasSharedClipboard ? specsWithClipboard : [],
      use: desktopChrome,
    },
    ...(hasSharedClipboard
      ? [{ name: "clipboard", testMatch: specsWithClipboard, workers: 1, use: desktopChrome }]
      : []),
  ],
});
