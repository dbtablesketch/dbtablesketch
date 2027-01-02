// The `test` of the installed app's tests: each has a server of its own (versioned-app-server.ts)
// that begins with the first of the two versions, and a page whose addresses start at it, with
// Browser as the place of new diagrams (PG-11.4).
import { test as playwrightTest } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { appBasePath, appVersions } from "./app-versions";
import { VersionedAppServer } from "./versioned-app-server";

export { expect } from "@playwright/test";

export const test = playwrightTest.extend<{ appServer: VersionedAppServer }>({
  // Playwright reads a fixture's dependencies from this pattern; this one has none.
  // eslint-disable-next-line no-empty-pattern
  appServer: async ({}, use) => {
    const appServer = new VersionedAppServer(appBasePath);
    await appServer.start(appVersions.first.buildFolder);
    await use(appServer);
    await appServer.stop();
  },
  baseURL: async ({ appServer }, use) => {
    await use(appServer.origin);
  },
  storageState: async ({ appServer }, use) => {
    await use(answeredStorageState(appServer.origin));
  },
});
