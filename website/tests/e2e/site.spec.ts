import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

import { newestReleaseCount, olderPageSize } from "../../lib/changelog/changelog-pages";
import { loadChangelog, type ShownChangelogRelease } from "../../lib/changelog/load-changelog";
import { docsPageOrder, sidebarLinkOrder } from "../../lib/docs/docs-page-order";
import { siteOrigin } from "../../lib/site-address";
import { createDiagramInApp, expectAppAtDeepLinkDiagram, expectPathname } from "./app-deep-links";
import { test } from "./checkout-site";
import {
  crawlSite,
  expectEveryDocsPageVisited,
  linkedSitePaths,
  siteStartPaths,
} from "./site-crawl";

const repositoryFolder = join(import.meta.dirname, "..", "..", "..");
const wikiFolder = join(repositoryFolder, "docs", "wiki");

/** The releases the tested build shows, or null when a deployed site is tested (SITE_URL). */
function builtReleases(): ShownChangelogRelease[] | null {
  return (process.env.SITE_URL ?? "") === "" ? loadChangelog() : null;
}

/** The `## ` headings of a wiki page, outside code blocks: what its table of contents lists. */
function secondLevelHeadings(docsUrlPath: string): string[] {
  const slug = docsUrlPath.replace(/^\/docs\/?/, "").replace(/\/$/, "");
  const markdown = readFileSync(join(wikiFolder, `${slug === "" ? "index" : slug}.md`), "utf8");
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, "");
  return [...withoutCode.matchAll(/^## (.+)$/gm)].map((match) => (match[1] ?? "").trim());
}

/**
 * The first entry of the changelog whose text is cut off at this width. An entry just over the
 * length that gives it a button can fit into its two lines, and the newest releases may have short
 * entries alone, so the browser is asked, and older releases are loaded until there is one.
 */
async function findCutOffEntry(page: Page): Promise<Locator> {
  const releaseSections = page.getByTestId("changelog-release");
  const showOlder = page.getByRole("button", { name: "Show older releases" });
  await expect(releaseSections.first()).toBeVisible();
  for (;;) {
    // Every entry counts here, the ones behind Show more too: those have no height, so none is cut off.
    const entries = releaseSections.locator("li");
    const position = await entries.evaluateAll(async (listItems) => {
      await document.fonts.ready;
      return listItems.findIndex((listItem) => {
        const clampedText = listItem.querySelector(".changelog-clamped");
        return clampedText !== null && clampedText.scrollHeight > clampedText.clientHeight;
      });
    });
    if (position !== -1) {
      return entries.nth(position);
    }
    if ((await showOlder.count()) === 0) {
      throw new Error("No entry of the changelog is cut off at this width, so none can be opened.");
    }
    const sectionCount = await releaseSections.count();
    await showOlder.click();
    await expect.poll(() => releaseSections.count()).toBeGreaterThan(sectionCount);
  }
}

test.describe("Pages site", () => {
  test("WS-01.1 the landing page, the docs and the app load under the base path", async ({
    checkoutPath,
    page,
  }) => {
    await page.goto(`${checkoutPath}/`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Design your database on a canvas or in code" }),
    ).toBeVisible();

    await page.goto(`${checkoutPath}/docs/`);
    await expect(page.getByRole("heading", { level: 1, name: "Introduction" })).toBeVisible();

    await page.goto(`${checkoutPath}/docs/getting-started/`);
    await expect(page.getByRole("heading", { level: 1, name: "Getting started" })).toBeVisible();

    await page.goto(`${checkoutPath}/`);
    // The hero's button opens the app in the same tab; the header's link opens a new one.
    await page.locator("section").first().getByRole("link", { name: "Open the app" }).click();
    await expectPathname(page, `${checkoutPath}/app/`);
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  });

  test("WS-01.3 reloading a deep app link opens the app at that route", async ({
    checkoutPath,
    page,
  }) => {
    const diagramId = await createDiagramInApp(page, checkoutPath);
    const response = await page.goto(`${checkoutPath}/app/d/${diagramId}`);
    // GitHub Pages answers with the website's 404.html, which sends the path to the app.
    expect(response?.status()).toBe(404);
    await expectAppAtDeepLinkDiagram(page);
    expect(new URL(page.url()).pathname).toBe(`${checkoutPath}/app/d/${diagramId}`);

    await page.reload();
    await expectAppAtDeepLinkDiagram(page);
    expect(new URL(page.url()).pathname).toBe(`${checkoutPath}/app/d/${diagramId}`);
  });

  test("WS-01.3 a deep app link keeps its query and its # part", async ({ checkoutPath, page }) => {
    const diagramId = await createDiagramInApp(page, checkoutPath);
    await page.goto(`${checkoutPath}/app/d/${diagramId}?view=code#table-users`);
    await expectAppAtDeepLinkDiagram(page);
    const url = new URL(page.url());
    expect(url.pathname).toBe(`${checkoutPath}/app/d/${diagramId}`);
    expect(url.search).toBe("?view=code");
    expect(url.hash).toBe("#table-users");
  });

  test("WS-03.3 the docs search finds a docs page by its text", async ({ checkoutPath, page }) => {
    await page.goto(`${checkoutPath}/docs/`);
    await page
      .getByRole("button", { name: /search/i })
      .first()
      .click();
    const searchBox = page
      .getByRole("dialog")
      .getByRole("textbox")
      .or(page.getByPlaceholder(/search/i).last());
    await searchBox.fill("sun and moon");
    await page.getByRole("dialog").getByText("Getting started").first().click();
    await expectPathname(page, `${checkoutPath}/docs/getting-started/`);
  });

  test("WS-03.2 the sidebar, table of contents and previous / next links follow meta.json", async ({
    checkoutPath,
    page,
  }) => {
    const pageOrder = docsPageOrder(wikiFolder);
    const sidebarOrder = sidebarLinkOrder(wikiFolder).map((path) => `${checkoutPath}${path}`);
    expect(pageOrder.length).toBeGreaterThan(1);
    // What the docs' sidebar takes over from the top menu of the site (layout.shared.tsx).
    const topMenuLinks = new Set<string | null>(
      ["/sponsor/", "/app/"].map((path) => `${checkoutPath}${path}`),
    );

    for (const docsPath of pageOrder) {
      await page.goto(`${checkoutPath}${docsPath}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      // The sidebar lists the meta.json entries in order, after the links of the top menu.
      const sidebarLinks = await page
        .locator(`#nd-sidebar a[data-active][href^="${checkoutPath}/"]`)
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
      expect(sidebarLinks.filter((href) => !topMenuLinks.has(href))).toEqual(sidebarOrder);

      // The table of contents lists the page's second-level headings.
      const tableOfContents = page.locator("#nd-toc");
      for (const heading of secondLevelHeadings(docsPath)) {
        await expect(
          tableOfContents.getByRole("link", { name: heading, exact: true }),
        ).toBeVisible();
      }

      // The previous / next links at the end of the page are its neighbours in the sidebar.
      const position = sidebarOrder.indexOf(`${checkoutPath}${docsPath}`);
      const neighbours = [sidebarOrder[position - 1], sidebarOrder[position + 1]].filter(
        (path) => path !== undefined,
      );
      const pagerLinks = await page
        .locator("article#nd-page > div:last-child > a")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
      expect(pagerLinks, `previous / next on ${docsPath}`).toEqual(neighbours);
    }
  });

  test("WS-06.1 /changelog/ shows each GitHub release with its date, newest first", async ({
    checkoutPath,
    page,
  }) => {
    await page.goto(`${checkoutPath}/changelog/`);
    const releaseSections = page.getByTestId("changelog-release");
    await expect(releaseSections.first()).toBeVisible();
    const releases = builtReleases();
    if (releases === null) {
      // The live site: what its build read is not here, so each release is checked by itself.
      const newestSection = releaseSections.first();
      await expect(newestSection.getByRole("heading", { level: 2 })).toHaveText(/^\d+\.\d+\.\d+/);
      await expect(newestSection.locator("time")).toHaveAttribute(
        "datetime",
        /^\d{4}-\d{2}-\d{2}$/,
      );
      await expect(newestSection.getByRole("listitem").first()).toBeVisible();
      return;
    }

    // The page holds the newest releases only, and each click loads a few older ones.
    let shownCount = Math.min(newestReleaseCount, releases.length);
    await expect(releaseSections).toHaveCount(shownCount);
    while (shownCount < releases.length) {
      await page.getByRole("button", { name: "Show older releases" }).click();
      shownCount = Math.min(shownCount + olderPageSize, releases.length);
      await expect(releaseSections).toHaveCount(shownCount);
    }
    await expect(page.getByRole("button", { name: "Show older releases" })).toHaveCount(0);
    for (const [index, release] of releases.entries()) {
      const releaseSection = releaseSections.nth(index);
      await expect(releaseSection.getByRole("heading", { level: 2 })).toHaveText(release.version);
      if (release.releaseDate !== "") {
        await expect(releaseSection.locator("time")).toHaveAttribute(
          "datetime",
          release.releaseDate,
        );
      }
      // Long lists wait behind a button, and every entry is there once they are shown.
      const showMore = releaseSection.getByRole("button", { name: /^Show \d+ more$/ });
      while ((await showMore.count()) > 0) {
        await showMore.first().click();
      }
      await expect(releaseSection.getByRole("listitem")).toHaveCount(
        release.groups.reduce((count, group) => count + group.entries.length, 0),
      );
    }
  });

  test("WS-06.1 the changelog is searched, narrowed to one kind and opened entry by entry", async ({
    checkoutPath,
    page,
  }) => {
    await page.goto(`${checkoutPath}/changelog/`);
    const entries = page.getByTestId("changelog-release").getByRole("listitem");
    const longEntry = await findCutOffEntry(page);
    const closedHeight = (await longEntry.boundingBox())!.height;
    await longEntry.getByRole("button", { name: "Show all of it" }).click();
    await expect(longEntry.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect((await longEntry.boundingBox())!.height).toBeGreaterThan(closedHeight);

    await page.getByRole("button", { name: /^Fixed/ }).click();
    await expect(page.locator("[data-changelog-group]").first()).toHaveAttribute(
      "data-changelog-group",
      "Fixed",
    );
    await expect(page.locator('[data-changelog-group="Added"]')).toHaveCount(0);

    await page.getByRole("button", { name: /^All/ }).click();
    const search = page.getByLabel("Search the changelog");
    await search.fill("dbml");
    await expect(page.getByRole("status")).toContainText('found for "dbml"');
    for (const entry of await entries.all()) {
      await expect(entry).toContainText(/dbml/i);
    }
    await search.fill("no entry has these words");
    await expect(entries).toHaveCount(0);
    await page.getByRole("button", { name: "Show every change" }).click();
    await expect(search).toHaveValue("");
    await expect(entries.first()).toBeVisible();
  });

  test("WS-06.1 the changelog shows every entry whole without JavaScript", async ({
    checkoutPath,
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`${checkoutPath}/changelog/`);
    const allEntries = page.getByTestId("changelog-release").locator("li");
    await expect(allEntries.first()).toBeVisible();
    // Nothing waits behind a button that would not work.
    await expect(page.getByTestId("changelog-release").getByRole("listitem")).toHaveCount(
      await allEntries.count(),
    );
    await expect(page.getByLabel("Search the changelog")).toBeHidden();
    await context.close();
  });

  test("WS-05.1 llms.txt links every docs page with its description, llms-full.txt holds their text", async ({
    checkoutPath,
    request,
  }) => {
    const llmsResponse = await request.get(`${checkoutPath}/llms.txt`);
    expect(llmsResponse.status()).toBe(200);
    const llmsText = await llmsResponse.text();
    expect(llmsText).toMatch(/^# DBTableSketch\n\n> /);

    const fullResponse = await request.get(`${checkoutPath}/llms-full.txt`);
    expect(fullResponse.status()).toBe(200);
    const fullText = await fullResponse.text();

    const linkedPaths = linkedSitePaths(llmsText);
    expect(linkedPaths.length).toBeGreaterThan(docsPageOrder(wikiFolder).length);
    for (const docsPath of docsPageOrder(wikiFolder)) {
      const docsUrl = `${siteOrigin}${checkoutPath}${docsPath}`;
      // Listed as "- [Title](url): description", with a description.
      expect(llmsText).toMatch(new RegExp(`- \\[[^\\]]+\\]\\(${docsUrl}\\): \\S`));
      expect(fullText).toContain(`Source: ${docsUrl}\n`);
    }
    // Every address it gives answers.
    for (const linkedPath of linkedPaths) {
      expect((await request.get(linkedPath)).status(), linkedPath).toBe(200);
    }
  });

  test("the theme switch sets the theme it shows and keeps it after a reload", async ({
    checkoutPath,
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${checkoutPath}/`);
    const html = page.locator("html");
    const themeSwitch = () =>
      page.getByRole("group", { name: "Theme" }).filter({ visible: true }).first();
    await expect(html).not.toHaveClass(/dark/);
    await expect(themeSwitch().getByRole("button")).toHaveCount(2);
    await expect(themeSwitch().getByRole("button", { name: "Light" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await themeSwitch().getByRole("button", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);
    await expect(themeSwitch().getByRole("button", { name: "Dark" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // Clicking the current choice again keeps it.
    await themeSwitch().getByRole("button", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);

    await page.reload();
    await expect(html).toHaveClass(/dark/);

    await themeSwitch().getByRole("button", { name: "Light" }).click();
    await expect(html).not.toHaveClass(/dark/);

    // The docs pages use the same switch.
    await page.goto(`${checkoutPath}/docs/`);
    await themeSwitch().getByRole("button", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);
  });

  test("other missing paths show the website's not found page", async ({ checkoutPath, page }) => {
    const response = await page.goto(`${checkoutPath}/no-such-page/`);
    expect(response?.status()).toBe(404);
    await expect(page.getByTestId("not-found-title")).toHaveText("Page not found");
    expect(new URL(page.url()).pathname).toBe(`${checkoutPath}/no-such-page/`);
  });

  test("WS-10.1 every page loads under the base path and every internal link resolves", async ({
    checkoutPath,
    page,
    request,
  }) => {
    const visited = await crawlSite(page, request, {
      startPaths: siteStartPaths(checkoutPath),
      hasApp: true,
      siteBasePath: checkoutPath,
    });
    expect([...visited]).toEqual(
      expect.arrayContaining([
        `${checkoutPath}/`,
        `${checkoutPath}/docs/`,
        `${checkoutPath}/docs/getting-started/`,
        `${checkoutPath}/changelog/`,
        `${checkoutPath}/app/`,
        `${checkoutPath}/llms.txt`,
        `${checkoutPath}/llms-full.txt`,
        `${checkoutPath}/agents.md`,
        `${checkoutPath}/schema-patch-contract.json`,
      ]),
    );
    expectEveryDocsPageVisited(visited, checkoutPath);
    // WS-07.8: once a release is shown, the landing page's Self-host link brings /download/ in.
    await page.goto(`${checkoutPath}/`);
    const selfHostLinks = page.locator("section#hero").getByRole("link", { name: "Self-host" });
    if ((await selfHostLinks.count()) > 0) {
      expect(visited.has(`${checkoutPath}/download/`), "/download/ was not visited").toBe(true);
    }
  });

  for (const pagePath of ["/", "/docs/", "/changelog/"]) {
    test(`WS-10.2 axe finds no accessibility violations on ${pagePath} in light and dark`, async ({
      checkoutPath,
      page,
    }) => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.goto(`${checkoutPath}${pagePath}`);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        // WCAG 2.1 A and AA rules, as in SendMock: Fumadocs' table of contents sits outside a
        // landmark, which only axe's best-practice "region" rule reports.
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          results.violations,
          `${pagePath} ${colorScheme}: ${JSON.stringify(results.violations, null, 2)}`,
        ).toEqual([]);
      }
    });
  }
});
