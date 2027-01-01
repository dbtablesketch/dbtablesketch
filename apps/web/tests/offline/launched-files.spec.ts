// A diagram's file that the system hands to the installed app (PG-18.7), with a made-up queue.
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { putDeviceFile, readDeviceFile, useDeviceFiles } from "../e2e/device-files";
import { blogFileText, blogId, renameDiagram } from "../e2e/diagram-files";
import { launchConsumerCount, launchWithFiles, useLaunchQueue } from "../e2e/launched-files-steps";
import { expect, test } from "./offline-app-test";
import { offlineAppDiagrams } from "./offline-app-steps";

const shopFileText = readFileSync(
  new URL("../../../../packages/file-format/fixtures/valid/every-field.dbts.json", import.meta.url),
  "utf8",
);
const shopId = (JSON.parse(shopFileText) as { id: string }).id;
const firstVisitQuestion = (page: Page) =>
  page.getByRole("dialog", { name: "Where should new diagrams be saved?" });
const editorTitle = (page: Page) => page.getByTestId("editor-title");

/** The app's start page with two diagrams and a file of somebody else on the device. */
async function openWithDeviceFiles(page: Page): Promise<void> {
  await useDeviceFiles(page);
  await useLaunchQueue(page);
  await page.goto(offlineAppDiagrams.listAddress);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await putDeviceFile(page, "shop.dbts.json", shopFileText);
  await putDeviceFile(page, "other.dbts.json", '{ "name": "not a diagram" }');
}

test("PG-18.7 a launched file opens as a linked file, which Save writes", async ({ page }) => {
  await openWithDeviceFiles(page);
  await launchWithFiles(page, offlineAppDiagrams.listAddress, ["blog.dbts.json"]);
  await expect(page).toHaveURL(offlineAppDiagrams.diagramAddress(blogId));
  await expect(editorTitle(page)).toHaveText("Blog");

  await renameDiagram(page, "Company blog");
  await page.keyboard.press("ControlOrMeta+s");
  await expect.poll(() => readDeviceFile(page, "blog.dbts.json")).toContain("Company blog");
});

test("PG-18.7 the same file once more does no harm, and the list stays within reach", async ({
  page,
}) => {
  await openWithDeviceFiles(page);
  await launchWithFiles(page, offlineAppDiagrams.listAddress, ["blog.dbts.json"]);
  await expect(editorTitle(page)).toHaveText("Blog");
  await renameDiagram(page, "Company blog");
  await page.keyboard.press("ControlOrMeta+s");
  await expect.poll(() => readDeviceFile(page, "blog.dbts.json")).toContain("Company blog");

  await page.goto(offlineAppDiagrams.listAddress);
  await expect(page).toHaveURL(offlineAppDiagrams.diagramAddress(blogId));
  await expect(editorTitle(page)).toHaveText("Company blog");

  // A page that began in the editor takes no file, so the list opens and not the file again.
  await page.reload();
  await expect(editorTitle(page)).toHaveText("Company blog");
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page.getByRole("list", { name: "Your diagrams" })).toContainText("Company blog");
  expect(await launchConsumerCount(page)).toBe(0);
});

test("PG-18.7 two files in one start open in two windows, each linked", async ({ page }) => {
  await openWithDeviceFiles(page);
  const opening = page.waitForEvent("popup");
  await launchWithFiles(page, offlineAppDiagrams.listAddress, ["blog.dbts.json", "shop.dbts.json"]);
  const otherPage = await opening;
  await expect(page).toHaveURL(offlineAppDiagrams.diagramAddress(blogId));
  await expect(editorTitle(page)).toHaveText("Blog");
  await expect(otherPage).toHaveURL(offlineAppDiagrams.diagramAddress(shopId));

  await renameDiagram(otherPage, "Whole shop");
  await otherPage.keyboard.press("ControlOrMeta+s");
  await expect.poll(() => readDeviceFile(page, "shop.dbts.json")).toContain("Whole shop");
  expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogFileText);
});

test("PG-18.7 when the browser blocks the second window a message names the file", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await openWithDeviceFiles(page);
  await launchWithFiles(page, offlineAppDiagrams.listAddress, ["blog.dbts.json", "shop.dbts.json"]);
  await expect(editorTitle(page)).toHaveText("Blog");
  const message = page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "One file was not opened" });
  await expect(message).toContainText("shop.dbts.json");
});

test("PG-18.7 a file that is no diagram says so and leaves the start page", async ({ page }) => {
  await openWithDeviceFiles(page);
  await launchWithFiles(page, offlineAppDiagrams.listAddress, ["other.dbts.json"]);
  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: "The file could not be opened" }),
  ).toBeVisible();
  await expect(page).toHaveURL(offlineAppDiagrams.listAddress);
});

test("PG-18.7 a browser without the queue starts as always", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "launchQueue", { value: undefined, configurable: true });
  });
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(offlineAppDiagrams.listAddress);
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  await expect(page.getByRole("button", { name: "New diagram" }).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test.describe("on a first visit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("PG-18.7 the question where to save does not lie over a launched diagram, and comes later", async ({
    page,
  }) => {
    await openWithDeviceFiles(page);
    await expect(firstVisitQuestion(page)).toBeVisible();
    await launchWithFiles(page, offlineAppDiagrams.listAddress, ["blog.dbts.json"]);
    await expect(editorTitle(page)).toHaveText("Blog");
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
    await expect(firstVisitQuestion(page)).toHaveCount(0);

    await launchWithFiles(page, offlineAppDiagrams.listAddress, []);
    await expect(firstVisitQuestion(page)).toBeVisible();
  });
});
