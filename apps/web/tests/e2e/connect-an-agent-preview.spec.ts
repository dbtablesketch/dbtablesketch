// Connect an agent in the design preview (MC-05.3, MC-05.5), and nowhere in the static build's settings. The
// server build runs the same section against the real server in tests/server/connect-an-agent.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/tokens`;

test("MC-05.3 the preview has the section with a tab for each program", async ({ page }) => {
  await page.goto(`${previewAddress}/list`);
  const section = page.getByRole("region", { name: "Connect an agent" });
  for (const name of ["Claude Code", "Codex", "Grok Build", "VS Code"]) {
    await section.getByRole("tab", { name }).click();
    await expect(section.getByRole("tabpanel", { name })).toContainText(
      "https://diagrams.example.com/mcp",
    );
  }
  await expectNoAxeViolationsInBothThemes(page, "Connect an agent in the preview");
});

test("MC-05.5 the preview has no section while the API is off", async ({ page }) => {
  await page.goto(`${previewAddress}/closed`);
  await expect(page.getByTestId("api-closed")).toBeVisible();
  await expect(page.getByRole("region", { name: "Connect an agent" })).toHaveCount(0);
});

test("MC-05.5 the static build has no Connect an agent", async ({ page }) => {
  await page.goto(`${basePath}/settings/tokens`);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.getByText("Connect an agent")).toHaveCount(0);
});
