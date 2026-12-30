// What search engines read: the sitemap, one address for each page, and the structured data.
import { expect, test } from "@playwright/test";

import { siteOrigin } from "../../lib/site-address";
import { basePath } from "../../playwright.config";

/** The site under test is built with the base path, on another domain. */
const pathOf = (address: string) => new URL(address).pathname;

test.describe("Search engines", () => {
  test("every page of the sitemap answers, with its own address, title and description", async ({
    page,
    request,
  }) => {
    const sitemap = await (await request.get(`${basePath}/sitemap.xml`)).text();
    const addresses = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!);
    expect(addresses.length).toBeGreaterThan(10);
    expect(new Set(addresses).size).toBe(addresses.length);

    const titles = new Set<string>();
    for (const address of addresses) {
      expect(address.startsWith(`${siteOrigin}${basePath}/`), address).toBe(true);
      const response = await page.goto(pathOf(address), { waitUntil: "domcontentloaded" });
      expect(response?.status(), address).toBe(200);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", address);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", address);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S{2,}/);
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
      await expect(page.locator("h1")).toHaveCount(1);
      titles.add(await page.title());
    }
    expect(titles.size).toBe(addresses.length);
  });

  test("robots.txt lets everybody in and names the sitemap", async ({ request }) => {
    const robots = await (await request.get(`${basePath}/robots.txt`)).text();
    expect(robots).toContain("Allow: /");
    expect(robots).not.toContain("Disallow: /");
    expect(robots).toContain(`Sitemap: ${siteOrigin}${basePath}/sitemap.xml`);
  });

  test("the landing page describes the app as free software in structured data", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    const text = await page.locator('script[type="application/ld+json"]').textContent();
    const data = JSON.parse(text ?? "") as { "@graph": Record<string, unknown>[] };
    const app = data["@graph"].find((entry) => entry["@type"] === "SoftwareApplication");
    expect(app).toMatchObject({ name: "DBTableSketch", isAccessibleForFree: true });
    expect(app?.url).toMatch(/^https:\/\//);
  });

  test("a missing page is kept out of search results", async ({ page }) => {
    await page.goto(`${basePath}/no-such-page/`);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });
});
