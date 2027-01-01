// What search engines read: the sitemap, one address for each page, and the structured data.
import { expect, test } from "@playwright/test";

import { type SearchPhrasePlace, searchPhrases } from "../../lib/landing/search-phrases";
import { siteOrigin } from "../../lib/site-address";
import { basePath } from "../../playwright.config";
import { everyPageTimeoutMilliseconds, onePageTimeoutMilliseconds } from "./site-crawl";

/** The site under test is built with the base path, on another domain. */
const pathOf = (address: string) => new URL(address).pathname;

test.describe("Search engines", () => {
  test("every page of the sitemap answers, with its own address, title and description", async ({
    page,
    request,
  }) => {
    test.setTimeout(everyPageTimeoutMilliseconds);
    const sitemap = await (await request.get(`${basePath}/sitemap.xml`)).text();
    const addresses = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!);
    expect(addresses.length).toBeGreaterThan(10);
    expect(new Set(addresses).size).toBe(addresses.length);

    const titles = new Set<string>();
    for (const address of addresses) {
      expect(address.startsWith(`${siteOrigin}${basePath}/`), address).toBe(true);
      const response = await page.goto(pathOf(address), {
        waitUntil: "domcontentloaded",
        timeout: onePageTimeoutMilliseconds,
      });
      expect(response?.status(), address).toBe(200);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", address);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", address);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S{2,}/);
      await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        "index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1",
      );
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_US");
      await expect(page.locator("h1")).toHaveCount(1);
      const title = await page.title();
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
      titles.add(title);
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
    request,
  }) => {
    await page.goto(`${basePath}/`);
    const text = await page.locator('script[type="application/ld+json"]').textContent();
    const data = JSON.parse(text ?? "") as { "@graph": Record<string, unknown>[] };
    const app = data["@graph"].find((entry) => entry["@type"] === "SoftwareApplication");
    expect(app).toMatchObject({ name: "DBTableSketch", isAccessibleForFree: true });
    expect(app?.url).toMatch(/^https:\/\//);
    expect(app?.featureList).toContain("ER diagram editor on a canvas");
    const project = data["@graph"].find((entry) => entry["@type"] === "Project");
    expect(app?.publisher).toEqual({ "@id": project?.["@id"] });
    expect((await request.get(pathOf(String(project?.logo)))).status()).toBe(200);
    const screenshots = app?.screenshot as string[];
    expect(screenshots).toHaveLength(2);
    for (const screenshot of screenshots) {
      expect((await request.get(pathOf(screenshot))).status(), screenshot).toBe(200);
    }
  });

  test("a docs page says where it is in the docs, and more in its title than in its heading", async ({
    page,
  }) => {
    await page.goto(`${basePath}/docs/editor/import/`);
    await expect(page).toHaveTitle("Import SQL, DBML or schema.rb into a diagram | DBTableSketch");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Import");
    const text = await page.locator('script[type="application/ld+json"]').textContent();
    const data = JSON.parse(text ?? "") as {
      "@type": string;
      itemListElement: { name: string; item: string }[];
    };
    expect(data["@type"]).toBe("BreadcrumbList");
    expect(data.itemListElement).toHaveLength(4);
    expect(data.itemListElement[0]?.name).toBe("DBTableSketch");
    expect(data.itemListElement.at(-1)?.item).toBe(`${siteOrigin}${basePath}/docs/editor/import/`);
  });

  test("the site has icons as PNG too, its name and its color in both themes", async ({
    page,
    request,
  }) => {
    await page.goto(`${basePath}/`);
    await expect(page.locator('meta[name="application-name"]')).toHaveAttribute(
      "content",
      "DBTableSketch",
    );
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
    for (const icon of ['link[rel="icon"][type="image/png"]', 'link[rel="apple-touch-icon"]']) {
      const address = await page.locator(icon).getAttribute("href");
      const response = await request.get(new URL(address ?? "", page.url()).href);
      expect(response.status(), icon).toBe(200);
      expect(response.headers()["content-type"], icon).toBe("image/png");
    }
  });

  test("the landing page says what it is in the words people search for", async ({
    page,
    request,
  }) => {
    const html = await (await request.get(`${basePath}/`)).text();
    // Parsed without running its scripts, as a crawler gets it.
    const pageTexts: Record<SearchPhrasePlace, string> = await page.evaluate((pageHtml) => {
      const parsedPage = new DOMParser().parseFromString(pageHtml, "text/html");
      const takeText = (selector: string) =>
        [...parsedPage.body.querySelectorAll(selector)]
          .map((element) => {
            element.remove();
            return element.textContent ?? "";
          })
          .join("\n");
      takeText("script, style, template, noscript");
      const heading = takeText("h1, h2, h3");
      return { title: parsedPage.title, heading, text: parsedPage.body.textContent ?? "" };
    }, html);
    for (const { phrase, where } of searchPhrases) {
      const searchedText = pageTexts[where].replace(/\s+/g, " ").toLowerCase();
      expect.soft(searchedText, `"${phrase}" in the ${where}`).toContain(phrase.toLowerCase());
    }
  });

  test("a missing page is kept out of search results", async ({ page }) => {
    await page.goto(`${basePath}/no-such-page/`);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });
});
