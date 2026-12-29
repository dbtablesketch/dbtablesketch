// An agent's whole way on the static build (MC-08.1). On a server:
// tests/server/agent-tools-whole.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { browserWithTools } from "./agent-tools-pages";
import { designWithAnAgent } from "./agent-tools-whole-steps";
import { undoLastChange } from "./import-dialog-pages";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

test("MC-08.1 an agent opens a schema, reads it, suggests a change and reads what the person applied", async ({
  page,
}) => {
  await designWithAnAgent(page, `${basePath}/`);
  await expect(page.locator("[data-table-node]", { hasText: "articles" })).toBeVisible();
  await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
  // One undo takes the whole change back.
  await undoLastChange(page);
  await expect(page.locator("[data-table-node]", { hasText: "posts" })).toBeVisible();
  await expect(page.locator("[data-table-node]", { hasText: "slug" })).toHaveCount(0);
});
