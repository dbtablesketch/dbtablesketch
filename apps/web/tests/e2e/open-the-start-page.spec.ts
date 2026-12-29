// Opening the app without a diagram link shows the start page (PG-08.10), also in a browser where an
// earlier version stored that the diagram open last is opened again.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { chooseFileMenuItem } from "./diagram-files";

const savedDiagrams = [
  { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
  { id: "shop", name: "Shop", dialect: "mysql", tableCount: 6, savedAt: minutesAgo(10) },
] as const;

const savedDiagramList = (page: Page) => page.getByRole("list", { name: "Your diagrams" });

/** Saves the diagrams, then opens one. */
async function openDiagramFromList(page: Page, diagramName: string) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, [...savedDiagrams]);
  await page.reload();
  await savedDiagramList(page).getByRole("link", { name: diagramName }).click();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

test.describe("open the start page", () => {
  test("PG-08.10 opening the app without a diagram link shows the start page, not a diagram", async ({
    page,
  }) => {
    await openDiagramFromList(page, "Shop");
    await page.evaluate(() => {
      const key = "dbtablesketch.saving-preferences";
      const stored = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
      localStorage.setItem(key, JSON.stringify({ ...stored, isReopenLastDiagramOn: true }));
      localStorage.setItem("dbtablesketch.last-diagram", "shop");
    });

    await page.goto(`${basePath}/`);

    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Blog", "Shop"]);
    // By now a page that opens something by itself would have left.
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
    await expect(savedDiagramList(page)).toBeVisible();
  });

  test("PG-08.7 the logo goes to the diagram list", async ({ page }) => {
    await openDiagramFromList(page, "Shop");

    await page.getByRole("link", { name: "Back to your diagrams" }).click();

    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
    await expect(savedDiagramList(page)).toBeVisible();
  });

  test("PG-08.7 File > Close goes to the diagram list", async ({ page }) => {
    await openDiagramFromList(page, "Shop");
    await expect(page.getByTestId("saved-state")).toBeVisible();

    await chooseFileMenuItem(page, "Close");

    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
    await expect(savedDiagramList(page)).toBeVisible();
  });

  test("PG-08.10 a diagram link opens that diagram", async ({ page }) => {
    await openDiagramFromList(page, "Shop");

    await page.goto(`${basePath}/d/blog`);

    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  });
});
