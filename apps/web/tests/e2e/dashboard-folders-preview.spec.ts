// The dashboard's folders in the design preview (DM-02). The server build runs the same components
// against the real server in tests/server/dashboard-folders.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/places`;

test("DM-02.4 every state of the preview's folders fits a phone, and axe finds nothing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  for (const [state, folderCount] of [
    ["folders", 3],
    ["no-folders", 0],
    ["many-folders", 20],
    ["member-folders", 3],
  ] as const) {
    await page.goto(`${previewAddress}/${state}`);
    await expect(page.getByRole("button", { name: "New folder" })).toBeVisible();
    await expect(page.locator("[data-folder]")).toHaveCount(folderCount);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await expectNoAxeViolationsInBothThemes(page, `the preview's ${state}`);
  }
});

test("DM-02.5 the preview's member sees what they can open, and a folder with nothing for them", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/member-folders`);
  await expect(page.locator("[data-folder-count]")).toHaveText([
    "2 diagrams",
    "1 diagram",
    "No diagrams you can open",
  ]);
  await expect(page.getByRole("button", { name: "All team diagrams" })).toBeVisible();
  await page.getByRole("link", { name: /^Drafts/ }).click();
  await expect(page.getByRole("heading", { name: "Drafts" })).toBeVisible();
  await expect(page.locator("[data-empty-folder]")).toHaveText(
    "You cannot open the diagrams in this folder.",
  );
  await expectNoAxeViolationsInBothThemes(page, "an open folder");
});

test("DM-02.1 DM-02.6 the preview's folders are made and deleted by keyboard", async ({ page }) => {
  await page.goto(`${previewAddress}/folders`);
  await page.getByRole("button", { name: "New folder" }).press("Enter");
  const newFolder = page.getByRole("dialog", { name: "New folder" });
  await newFolder.getByLabel("Folder name").fill("billing");
  await page.keyboard.press("Enter");
  await expect(newFolder.getByText("There is a folder with this name already.")).toBeVisible();
  await expect(newFolder.getByLabel("Folder name")).toBeFocused();
  await expectNoAxeViolationsInBothThemes(page, "the New folder dialog");
  await newFolder.getByLabel("Folder name").fill("Customers");
  await page.keyboard.press("Enter");
  await expect(newFolder).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Customers/ })).toBeFocused();

  await page.getByRole("button", { name: "Actions for the folder Archive" }).press("Enter");
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Delete" })).toBeFocused();
  await page.keyboard.press("Enter");
  const question = page.getByRole("dialog", { name: 'Delete "Archive"?' });
  await expect(question).toContainText("Its 2 diagrams stay, without a folder.");
  await expectNoAxeViolationsInBothThemes(page, "the question before a delete");
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(question).toHaveCount(0);
  await expect(page.locator("[data-folder-name]")).toHaveText(["Billing", "Customers", "Drafts"]);
  await expect(page.locator("[data-dashboard-diagram]")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "New folder" })).toBeFocused();
});
