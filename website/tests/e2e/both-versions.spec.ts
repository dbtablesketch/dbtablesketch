// What search engines, agents and links find once the site has a stable release at the root and the
// beta at /next/ (WS-04.4). Runs on the fixture build `versioned-site`, and on the site itself, also
// the deployed one, from the first stable release on; until then it is skipped there. The stable app
// may be older than this checkout, so nothing here depends on a text of it.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { hasTwoVersions } from "./checkout-site";
import { expectNoDesignPreview } from "./no-design-preview-steps";
import {
  crawlSite,
  expectEveryDocsPageVisited,
  linkedSitePaths,
  siteStartPaths,
} from "./site-crawl";
import { betaBasePath, siteVersions } from "./versioned-site-pages";

test.beforeEach(async ({ request }, testInfo) => {
  // The fixture site always has both, so a build that lost one fails there and is not skipped.
  test.skip(
    testInfo.project.name !== "versioned-site" && !(await hasTwoVersions(request)),
    "The site has one version until the first stable release",
  );
});

const robotsOf = (page: Page) => page.locator('meta[name="robots"]');

/** The paths of the pages that the root's sitemap names. */
async function sitemapPaths(request: APIRequestContext): Promise<string[]> {
  const response = await request.get(`${basePath}/sitemap.xml`);
  expect(response.status()).toBe(200);
  const addresses = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)];
  return addresses.map(([, address = ""]) => new URL(address).pathname);
}

/** Links of the open page into /next/ outside the docs' switch between the versions. */
async function otherLinksToBeta(page: Page): Promise<string[]> {
  return page.locator("a[href]").evaluateAll(
    (links, betaFolder) =>
      links
        .filter((link) => link.closest('nav[aria-label="Version of the docs"]') === null)
        .map((link) => (link as HTMLAnchorElement).href)
        .filter((address) => new URL(address).pathname.startsWith(betaFolder)),
    `${betaBasePath}/`,
  );
}

test("WS-04.4 /sitemap.xml and /llms.txt name only stable pages", async ({ request }) => {
  const pagePaths = await sitemapPaths(request);
  expect(pagePaths).toContain(`${basePath}/docs/`);
  expect(pagePaths.filter((path) => path.startsWith(`${betaBasePath}/`))).toEqual([]);

  const llmsText = await (await request.get(`${basePath}/llms.txt`)).text();
  expect(llmsText).toContain("# DBTableSketch");
  expect(llmsText).not.toContain("/next/");
  // Both list the same docs.
  const llmsDocs = linkedSitePaths(llmsText).filter((path) => path.startsWith(`${basePath}/docs/`));
  expect(llmsDocs.sort()).toEqual(
    pagePaths.filter((path) => path.startsWith(`${basePath}/docs/`)).sort(),
  );
});

test("WS-04.4 /next/ has no sitemap and no robots.txt that names one", async ({ request }) => {
  for (const fileName of ["sitemap.xml", "robots.txt"]) {
    expect((await request.get(`${betaBasePath}/${fileName}`)).status(), fileName).toBe(404);
  }
});

test("WS-04.4 WS-10.1 every link of the stable site resolves, and only the switch leads to /next/", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const pagePaths = await sitemapPaths(request);
  const visited = await crawlSite(page, request, {
    startPaths: [...pagePaths, `${basePath}/llms.txt`, `${basePath}/llms-full.txt`],
    hasApp: true,
    checkPage: async (openPage, path) => {
      expect(await otherLinksToBeta(openPage), `${path} links the beta`).toEqual([]);
      // The site's own pages have a robots element, which lets a search result show more of them.
      const noindexElement = openPage.locator('meta[name="robots"][content*="noindex"]');
      await expect(noindexElement, `${path} is kept out of search results`).toHaveCount(0);
    },
  });
  expect([...visited]).toEqual(
    expect.arrayContaining([`${basePath}/app/`, `${basePath}/agents.md`, `${basePath}/download/`]),
  );
});

test("WS-04.4 WS-10.1 every link of the beta's site resolves, and each page has noindex", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const visited = await crawlSite(page, request, {
    startPaths: [...siteStartPaths(betaBasePath), `${betaBasePath}/download/`],
    hasApp: true,
    siteBasePath: betaBasePath,
    checkPage: async (openPage, path) => {
      await expect(robotsOf(openPage), `${path} has no noindex`).toHaveAttribute(
        "content",
        /noindex/,
      );
    },
  });
  expectEveryDocsPageVisited(visited, betaBasePath);
  expect(visited.has(`${betaBasePath}/app/`)).toBe(true);
});

test("WS-04.4 the beta's app has noindex and the stable one has not", async ({ request }) => {
  const robotsElement = /<meta name="robots" content="noindex"/;
  expect(await (await request.get(`${betaBasePath}/app/`)).text()).toMatch(robotsElement);
  expect(await (await request.get(`${basePath}/app/`)).text()).not.toMatch(robotsElement);
});

for (const { siteBasePath, channel } of siteVersions) {
  test(`DR-08.6 the ${channel} app has no design preview`, async ({ page }) => {
    await expectNoDesignPreview(page, `${siteBasePath}/app`);
  });

  test(`WS-04.4 WS-01.3 a deep link into the ${channel} app keeps its path, query and # part after a reload`, async ({
    page,
  }) => {
    const deepLink = `${siteBasePath}/app/d/no-such-diagram?view=code#table-users`;
    const expectAppAtDeepLink = async () => {
      // The attribute is on the app's page alone, not on the website's 404 page that leads to it.
      await expect(page.locator("body[data-sveltekit-preload-data]")).toBeAttached();
      await expect(page.getByRole("heading").first()).toBeVisible();
      await expect(page.getByTestId("not-found-title")).toHaveCount(0);
      const { pathname, search, hash } = new URL(page.url());
      expect(`${pathname}${search}${hash}`).toBe(deepLink);
    };
    await page.goto(deepLink);
    await expectAppAtDeepLink();
    await page.reload();
    await expectAppAtDeepLink();
  });
}

test.describe("with service workers", () => {
  test.use({ serviceWorkers: "allow" });

  test("PG-18.1 PG-18.3 the stable app and the beta each have a manifest, a worker and a cache of their own", async ({
    page,
    request,
  }) => {
    // Each worker loads its whole app, from the deployed site too.
    test.setTimeout(180_000);
    const appPaths = siteVersions.map(({ siteBasePath }) => `${siteBasePath}/app/`);
    const pathsWithWorker: string[] = [];
    for (const appPath of appPaths) {
      const manifest = await request.get(`${appPath}manifest.webmanifest`);
      expect(await manifest.json()).toMatchObject({ id: appPath, scope: appPath });
      await page.goto(appPath);
      await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
        "href",
        `${appPath}manifest.webmanifest`,
      );
      // A site built with PUBLIC_OFFLINE_APP=false has the worker that removes itself (PG-18.8),
      // which keeps no files and which no page registers.
      const workerCode = await (await request.get(`${appPath}service-worker.js`)).text();
      if (workerCode.includes("filesOfBuild")) {
        pathsWithWorker.push(appPath);
        await page.evaluate(async () => {
          await navigator.serviceWorker.ready;
        });
      }
    }

    const workerPaths = await page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistrations()).map(
        ({ scope }) => new URL(scope).pathname,
      ),
    );
    expect(workerPaths.sort()).toEqual([...pathsWithWorker].sort());
    const keptFiles = await page.evaluate(async () =>
      Promise.all(
        (await caches.keys()).map(async (cacheName) => ({
          cacheName,
          addresses: (await (await caches.open(cacheName)).keys()).map(({ url }) => url),
        })),
      ),
    );
    expect(keptFiles).toHaveLength(pathsWithWorker.length);
    for (const appPath of pathsWithWorker) {
      const ownCache = keptFiles.find(({ cacheName }) => cacheName.includes(` ${appPath} `));
      const paths = (ownCache?.addresses ?? []).map((address) => new URL(address).pathname);
      expect(paths).toContain(appPath);
      expect(paths.filter((path) => !path.startsWith(appPath))).toEqual([]);
    }
  });
});
