// The guided tour's page offers an agent in the browser no tools (NV-10.3): its diagram is only an example.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { browserWithTools, listedToolNames, whenPrefetched } from "./agent-tools-pages";
import { expectTourPage } from "./guided-tour-pages";
import { agentToolsSwitch, openPreferences, preferencesDialog } from "./preferences-pages";

test.use({ launchOptions: browserWithTools });

test("NV-10.3 the tour's page has no tools for an agent and no switch for them", async ({
  page,
}) => {
  await page.goto(`${basePath}/tour`);
  await expectTourPage(page);
  await whenPrefetched(page);
  expect(await listedToolNames(page)).toEqual([]);

  await openPreferences(page);
  await expect(preferencesDialog(page)).toBeVisible();
  await expect(agentToolsSwitch(page)).toHaveCount(0);
});
