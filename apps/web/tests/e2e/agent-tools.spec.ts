// A browser that has no tools for agents (MC-08.6), which is the browser of nearly everybody: the
// app loads and says nothing. With them: agent-tools-in-browser.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { followToolCode, giveTestTool, hasBrowserTools, whenPrefetched } from "./agent-tools-pages";
import { createEmptyDiagram } from "./diagram-files";

test("MC-08.6 a browser without the API loads none of the tools' code and shows no error", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(message.text());
    }
  });
  const scriptsWithToolCode = followToolCode(page);
  await giveTestTool(page);

  await createEmptyDiagram(page, { listAddress: `${basePath}/`, diagramName: "No tools" });
  expect(await hasBrowserTools(page)).toBe(false);
  await whenPrefetched(page);
  expect(await scriptsWithToolCode()).toEqual([]);

  await page.goto(`${basePath}/tools`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await whenPrefetched(page);
  expect(await scriptsWithToolCode()).toEqual([]);
  expect(problems).toEqual([]);
});
