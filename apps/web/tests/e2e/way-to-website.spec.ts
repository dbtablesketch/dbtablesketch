// From the app back to the website it is a part of: the logo with the name, and Website in the start
// page's bar. The tests' build is under `<site>/app`, so the website is the folder above it.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

const websitePath = basePath.replace(/app$/, "");

test.describe("way to the website", () => {
  test("the start page's logo and Website lead to the website", async ({ baseURL, page }) => {
    await page.goto(`${basePath}/`);
    const bar = page.getByRole("banner");
    const websiteAddress = new URL(websitePath, baseURL).href;
    await expect(bar.getByRole("link", { name: "DBTableSketch" })).toHaveAttribute(
      "href",
      websiteAddress,
    );
    await expect(bar.getByRole("link", { name: "Website", exact: true })).toHaveAttribute(
      "href",
      websiteAddress,
    );
    await bar.getByRole("link", { name: "DBTableSketch" }).click();
    await expect(page).toHaveURL(websiteAddress);
  });

  test("a tools page's logo leads to the website too", async ({ baseURL, page }) => {
    await page.goto(`${basePath}/tools/sql-formatter`);
    await expect(
      page.getByRole("banner").getByRole("link", { name: "DBTableSketch" }),
    ).toHaveAttribute("href", new URL(websitePath, baseURL).href);
  });
});
