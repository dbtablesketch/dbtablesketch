// People and groups in Manage access in the design preview (TM-04): `?show=sharing-team` shows the
// online shop in a team. The server build runs the same steps in
// tests/server/manage-access-people.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { accessChoice, accessDialog, openManageAccess, shareButton } from "./manage-access-pages";
import {
  accessEntry,
  accessManagers,
  addToAccess,
  checkPeopleByKeyboard,
  checkPeopleWithAxe,
  chooseLevel,
  expectPeopleFitAPhone,
  peopleSearch,
  removeAccessButton,
} from "./manage-access-people-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

async function openPreviewDialog(page: Page, shown = "sharing-team"): Promise<void> {
  await page.goto(`${basePath}/d/online-shop?show=${shown}`);
  await expect(shareButton(page)).toBeVisible();
  await openManageAccess(page);
  await expect(accessManagers(page)).toBeVisible();
}

test("TM-04.3 TM-04.5 the preview's team shows what each person really has", async ({ page }) => {
  await openPreviewDialog(page);
  await expect(accessManagers(page)).toContainText("Ada Admin (you), Cleo Example");
  await expect(accessManagers(page).getByRole("button")).toHaveCount(0);
  await expect(accessEntry(page, "Bea Member")).toContainText("Still can edit, from Everyone.");
  await expect(accessEntry(page, "Gus Guest")).toContainText("Can comment, given directly");
  await expect(accessChoice(page, "Private")).toHaveAccessibleDescription(
    "Only people with access can open it",
  );

  await chooseLevel(page, "Everyone", "edit", "comment");
  await expect(accessEntry(page, "Bea Member")).toContainText("Still can comment, from Everyone.");
  await removeAccessButton(page, "Everyone").click();
  await expect(accessEntry(page, "Everyone")).toHaveCount(0);
  await expect(accessEntry(page, "Bea Member")).toContainText("Can view, given directly");
  await addToAccess(page, "finn@", "Finn Sample", "edit");
  await expect(accessEntry(page, "Finn Sample")).toContainText("Can edit, given directly");
});

test("TM-04.3 the preview's personal diagram has only its owner and no search", async ({
  page,
}) => {
  await openPreviewDialog(page, "sharing");
  await expect(accessManagers(page)).toContainText("Owns this diagram");
  await expect(peopleSearch(page)).toHaveCount(0);
  await expect(accessChoice(page, "Private")).toHaveAccessibleDescription("Only you can open it");
});

test("TM-04.7 the preview's people and groups work by keyboard", async ({ page }) => {
  await openPreviewDialog(page);
  await checkPeopleByKeyboard(page, "Ana Example");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`TM-04.7 axe finds nothing on the preview's people and groups, which fit a phone, ${colorScheme}`, async ({
    page,
  }) => {
    await openPreviewDialog(page);
    await checkPeopleWithAxe(page, colorScheme, "a", { name: "Bea Member", level: "view" });
    await expectPeopleFitAPhone(page);
    await expect(accessDialog(page)).toBeVisible();
  });
}
