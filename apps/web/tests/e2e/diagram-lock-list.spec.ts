// A locked diagram in the static build's list (DM-12.8): Rename is off and says why, and the diagram is
// renamed again once it is unlocked. The server's lists are in tests/server/diagram-lock-lists.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "./diagram-files";
import { expectRenameIsOff, lockDiagram, lockMark, unlockButton } from "./diagram-lock-pages";
import { saveStatus } from "./saving-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

test("DM-12.8 a locked diagram is not renamed from the list, until it is unlocked", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  await expect(saveStatus(page)).toHaveText(/^saved/);
  await expectRenameIsOff(page);
  await expectNoAxeViolationsInBothThemes(page, "the list with the menu of a locked diagram", true);
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Blog" }).click();
  await unlockButton(page).click();
  await expect(lockMark(page)).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText(/^saved/);
  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "Actions for Blog" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const field = page.getByRole("dialog", { name: "Rename diagram" }).getByRole("textbox");
  await field.fill("Company blog");
  await field.press("Enter");
  await expect(page.getByRole("link", { name: "Company blog" })).toBeVisible();
});
