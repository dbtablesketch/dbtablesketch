// The guided tour's page keeps nothing (NV-10.3): what this browser stores is the same before and after a
// tour in which the example was changed, saved, undone and exported, and leaving asks nothing. On a
// server: tests/server/guided-tour.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableCount } from "./canvas-behavior-pages";
import { withoutFileSystemAccess } from "./diagram-files";
import {
  expectTourPage,
  readEverythingStored,
  tourBubble,
  tourButton,
  tourEnd,
  waitForLateWrites,
  walkToTheEnd,
  workInTheTour,
} from "./guided-tour-pages";
import { chooseMenuItem, fileMenuButton } from "./saving-editor-pages";

const tourAddress = `${basePath}/tour`;
const emptyListText = "No diagrams in this browser yet";

/** Opens the start page, whose storage is what everything is compared with. */
async function openStartPage(page: Page): Promise<string> {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  await expect(page.getByText(emptyListText)).toBeVisible();
  return readEverythingStored(page);
}

/** The questions the browser asks before a page is left. */
function recordQuestions(page: Page): string[] {
  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.type());
    void dialog.accept();
  });
  return questions;
}

test("NV-10.3 a tour that changes, saves, undoes and exports the example leaves the browser's storage as it was", async ({
  page,
}) => {
  const before = await openStartPage(page);
  await page.goto(tourAddress);
  await expectTourPage(page);
  expect(await readEverythingStored(page)).toBe(before);

  await workInTheTour(page);
  await waitForLateWrites(page);
  expect(await readEverythingStored(page)).toBe(before);

  await page.reload();
  await expectTourPage(page);
  expect(await readEverythingStored(page)).toBe(before);

  await page.goto(`${basePath}/`);
  await expect(page.getByText(emptyListText)).toBeVisible();
});

// Apart from the test above, whose messages can lie over the step's buttons.
test("NV-10.3 no step of a tour with a changed example writes to the browser's storage", async ({
  page,
}) => {
  const before = await openStartPage(page);
  await page.goto(tourAddress);
  await expectTourPage(page);
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(tableCount(page)).toContainText("19 tables");

  await walkToTheEnd(page, async () => {
    expect(await readEverythingStored(page)).toBe(before);
  });
  await waitForLateWrites(page);
  expect(await readEverythingStored(page)).toBe(before);
});

test.describe("in a browser that is new to the app", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("NV-10.3 the tour is the only window", async ({ page }) => {
    await page.goto(tourAddress);
    await expectTourPage(page);
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page.getByRole("dialog")).toHaveAccessibleName("The Tables list");
  });
});

test("NV-10.3 leaving right after a change asks nothing", async ({ page }) => {
  await openStartPage(page);
  const questions = recordQuestions(page);
  await page.goto(tourAddress);
  await expectTourPage(page);

  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(tableCount(page)).toContainText("19 tables");
  await page.reload();
  await expectTourPage(page);

  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(tableCount(page)).toContainText("19 tables");
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page).toHaveURL(`${basePath}/`);
  await expect(page.getByText(emptyListText)).toBeVisible();
  expect(questions).toEqual([]);
});

test("NV-10.3 nothing leads to a page that could not show the example", async ({ page }) => {
  await page.goto(tourAddress);
  await expectTourPage(page);

  await expect(page.getByRole("link", { name: "Docs", exact: true })).toHaveCount(0);
  await fileMenuButton(page).click();
  await expect(page.getByRole("menuitem", { name: /^New diagram/ })).toBeVisible();
  for (const name of [/^Open/, /^Switch diagram/, /^Make a copy/]) {
    await expect(page.getByRole("menuitem", { name })).toHaveCount(0);
  }
  await page.keyboard.press("Escape");
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "View" })
    .click();
  await expect(page.getByRole("menuitem", { name: /^Zoom in/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^Docs/ })).toHaveCount(0);
});

test("NV-10.5 skipped, the tour offers a new diagram, and it begins at the first step again", async ({
  page,
}) => {
  await openStartPage(page);
  await page.goto(tourAddress);
  await expectTourPage(page);
  await tourButton(page, "Next").click();
  await tourButton(page, "Skip tour").click();
  await expect(tourBubble(page)).toHaveCount(0);

  await tourEnd(page).getByRole("button", { name: "New diagram" }).click();
  await expect(page.getByRole("dialog", { name: "New diagram" })).toBeVisible();

  await page.goto(tourAddress);
  await expectTourPage(page);
});
