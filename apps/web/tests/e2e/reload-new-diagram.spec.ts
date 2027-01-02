// A new diagram in which nothing was changed yet opens again after a reload, Back and Forward
// (PG-08.12), also one from a file. Links are in diagram-links.spec.ts, and the playground's half is in
// tests/server/playground-unsaved-work.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { staticBuildDiagrams } from "./browser-diagrams";
import { chooseDeviceFile, putDeviceFile, useDeviceFiles } from "./device-files";
import {
  blogFileText,
  createEmptyDiagram,
  shopSqlFile,
  withoutFileSystemAccess,
} from "./diagram-files";
import { expectTablesInStatusBar } from "./import-dialog-pages";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";
import {
  createUnsavedDiagram,
  drawWithoutSaving,
  reloadUntouchedDiagram,
  unsavedWorkList,
} from "./unsaved-work-steps";

// A browser that is new to the app.
test.use({ storageState: { cookies: [], origins: [] } });

const editorTitle = (page: Page) => page.getByTestId("editor-title");
const editorProblem = (page: Page) => page.getByTestId("editor-problem");
const notHere = "This diagram is not in this browser";

test("PG-08.12 a new diagram opens again after a reload, unsaved and without a question", async ({
  page,
}) => {
  await reloadUntouchedDiagram(page, staticBuildDiagrams);
});

test("PG-08.12 it keeps its database, and Back and Forward open it too", async ({ page }) => {
  await createEmptyDiagram(page, { listAddress: `${basePath}/`, diagramName: "Shop orders" });
  const diagramAddress = page.url();
  const dialectButton = page.getByRole("button", { name: /^Dialect: PostgreSQL/ });

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(diagramAddress);
  await expect(editorTitle(page)).toHaveText("Shop orders");
  await expect(dialectButton).toBeVisible();

  await page.goBack();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await page.goForward();
  await expect(editorTitle(page)).toHaveText("Shop orders");
  await expect(saveStatus(page)).toHaveText("not saved yet");
  await page.reload();
  await expect(editorTitle(page)).toHaveText("Shop orders");
  await expect(dialectButton).toBeVisible();
});

test("PG-08.12 the address says that the diagram is not here in another tab", async ({
  page,
  context,
}) => {
  await createUnsavedDiagram(page, "Shop orders", staticBuildDiagrams);
  await page.reload();
  await expect(editorTitle(page)).toHaveText("Shop orders");

  const otherTab = await context.newPage();
  await otherTab.goto(page.url());
  await expect(editorProblem(otherTab)).toHaveText(notHere);
});

test("PG-08.12 work left with Don't save does not come back as the empty diagram", async ({
  page,
}) => {
  await createUnsavedDiagram(page, "Unwanted", staticBuildDiagrams);
  // The reload has this tab remember the diagram before it is changed.
  await page.reload();
  await expect(editorTitle(page)).toHaveText("Unwanted");
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(page.getByTestId("status-bar")).toContainText("1 table");
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await page
    .getByRole("dialog", { name: "Save changes before leaving?" })
    .getByRole("button", { name: "Don't save" })
    .click();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();

  await page.goBack();
  await expect(editorProblem(page)).toHaveText(notHere);
});

test("PG-08.12 after a change a reload offers the change, as before", async ({ page }) => {
  await drawWithoutSaving(page, "Shop orders", staticBuildDiagrams);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await expect(page.getByTestId("recovery-offer")).toBeVisible();
});

test("PG-08.12 a diagram from an SQL file opens again after a reload", async ({ page }) => {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (await chooser).setFiles(shopSqlFile);
  await expect(editorTitle(page)).toHaveText("shop");

  await page.reload();
  await expect(editorTitle(page)).toHaveText("shop");
  await expectTablesInStatusBar(page, 3);
  await expect(saveStatus(page)).toHaveText("not saved yet");
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await expect(unsavedWorkList(page)).toHaveCount(0);
});

test("PG-08.12 an opened file keeps its link after a reload", async ({ page }) => {
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page.getByTestId("linked-file")).toHaveText("blog.dbts.json");

  await page.reload();
  await expect(editorTitle(page)).toHaveText("Blog");
  await expect(page.getByTestId("linked-file")).toHaveText("blog.dbts.json");
});
