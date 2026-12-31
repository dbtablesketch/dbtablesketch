// The static build has no canvas threads, not even where the design preview is asked for them (DS-13.5).
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { card } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

test("DS-13.5 the static build's preview has no Thread tool, pin or tab", async ({ page }) => {
  await page.goto(`${basePath}/d/online-shop?show=threads`);
  await expect(card(page, "orders")).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.locator("[data-thread-pin]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /thread/i })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /^Threads/ })).toHaveCount(0);
});
