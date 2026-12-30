// From one version's docs to the other's, from each app to its own docs, and each search on its own
// (WS-04.3). Runs on the fixture build `versioned-site`, as versioned-site.spec.ts does, where only
// the beta has the page `betaOnlyDocsPage`.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { betaOnlyDocsPage } from "../../scripts/fixtures/versioned-site";
import { createDiagramInApp, expectPathname } from "./app-deep-links";
import { answeredInBothApps, betaBasePath, siteVersions } from "./versioned-site-pages";

test.use({
  storageState: async ({ baseURL }, use) => {
    await use(answeredInBothApps(baseURL ?? ""));
  },
});

const versionSwitch = (page: Page) => page.getByRole("navigation", { name: "Version of the docs" });

/** The switch shows this version as the one the reader is in, and links the other alone. */
async function expectSwitchAt(page: Page, version: "Stable" | "Beta") {
  await expect(versionSwitch(page).locator('[aria-current="true"]')).toHaveText(version);
  await expect(versionSwitch(page).getByRole("link")).toHaveText(
    version === "Stable" ? "Beta" : "Stable",
  );
}

async function openSearch(page: Page) {
  await page
    .getByRole("button", { name: /search/i })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return { dialog, searchBox: dialog.getByPlaceholder(/search/i) };
}

test("WS-04.3 the docs' switch keeps the page and its heading, both ways", async ({ page }) => {
  await page.goto(`${basePath}/docs/editor/canvas/#zoom`);
  await expectSwitchAt(page, "Stable");
  await versionSwitch(page).getByRole("link", { name: "Beta" }).click();
  await expect(page).toHaveURL(
    ({ pathname, hash }) => pathname === `${betaBasePath}/docs/editor/canvas/` && hash === "#zoom",
  );
  await expectSwitchAt(page, "Beta");

  // A heading chosen on the page goes along too.
  await page.locator("#nd-toc").getByRole("link", { name: "Minimap" }).click();
  await expect(page).toHaveURL(({ hash }) => hash === "#minimap");
  await versionSwitch(page).getByRole("link", { name: "Stable" }).click();
  await expect(page).toHaveURL(
    ({ pathname, hash }) => pathname === `${basePath}/docs/editor/canvas/` && hash === "#minimap",
  );
  await expectSwitchAt(page, "Stable");
});

test("WS-04.3 the switch follows the reader through the docs and is used by keyboard", async ({
  page,
}) => {
  await page.goto(`${basePath}/docs/`);
  // A link inside the site changes the page without loading it again.
  await page.locator("#nd-sidebar").getByRole("link", { name: "Getting started" }).click();
  await expectPathname(page, `${basePath}/docs/getting-started/`);
  const betaLink = versionSwitch(page).getByRole("link", { name: "Beta" });
  await expect(betaLink).toHaveAttribute("href", `${betaBasePath}/docs/getting-started/`);

  // By Tab from the search, which is above it in the sidebar.
  await page
    .locator("#nd-sidebar")
    .getByRole("button", { name: /search/i })
    .focus();
  await page.keyboard.press("Tab");
  await expect(betaLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expectPathname(page, `${betaBasePath}/docs/getting-started/`);
});

test("WS-04.3 from a page the other version lacks the switch leads to its first docs page", async ({
  page,
}) => {
  await page.goto(`${betaBasePath}/docs/editor/${betaOnlyDocsPage.name}/#a-heading`);
  await expect(page.getByRole("heading", { level: 1, name: betaOnlyDocsPage.title })).toBeVisible();
  await versionSwitch(page).getByRole("link", { name: "Stable" }).click();
  await expect(page).toHaveURL(
    ({ pathname, hash }) => pathname === `${basePath}/docs/` && hash === "",
  );
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("WS-04.3 a phone has the switch in the docs' menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`${basePath}/docs/editor/canvas/`);
  await page
    .locator("#nd-subnav")
    .getByRole("button", { name: /sidebar/i })
    .click();
  await versionSwitch(page).getByRole("link", { name: "Beta" }).click();
  await expectPathname(page, `${betaBasePath}/docs/editor/canvas/`);
});

test("WS-04.3 the stable docs with the switch pass axe in light and dark", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(`${basePath}/docs/`);
    await expect(versionSwitch(page)).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  }
});

test("WS-04.3 the beta's search finds a page that only the beta has, and opens it there", async ({
  page,
}) => {
  await page.goto(`${betaBasePath}/docs/`);
  const { dialog, searchBox } = await openSearch(page);
  await searchBox.fill("quillfeather");
  await dialog.getByText(betaOnlyDocsPage.title).first().click();
  await expectPathname(page, `${betaBasePath}/docs/editor/${betaOnlyDocsPage.name}/`);
});

test("WS-04.3 the stable search finds its own pages and none that only the beta has", async ({
  page,
}) => {
  const searchIndexes: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.includes("/api/search")) {
      searchIndexes.push(pathname);
    }
  });
  await page.goto(`${basePath}/docs/`);
  const { dialog, searchBox } = await openSearch(page);
  await searchBox.fill("quillfeather");
  await expect(dialog.getByText("No results found")).toBeVisible();
  await expect(dialog.getByText(betaOnlyDocsPage.title)).toHaveCount(0);

  await searchBox.fill("sun and moon");
  await dialog.getByText("Getting started").first().click();
  await expectPathname(page, `${basePath}/docs/getting-started/`);
  expect(new Set(searchIndexes)).toEqual(new Set([`${basePath}/api/search`]));
});

for (const { siteBasePath, channel } of siteVersions) {
  test(`WS-04.3 Help in the ${channel} app leads to the docs of its own site`, async ({
    page,
    context,
  }) => {
    await createDiagramInApp(page, siteBasePath);
    const docsPath = `${siteBasePath}/docs/`;

    await page.getByRole("button", { name: "Help", exact: true }).click();
    const openedTab = context.waitForEvent("page");
    await page.getByRole("menuitem", { name: "Documentation" }).click();
    const docsTab = await openedTab;
    await expectPathname(docsTab, docsPath);
    await expectSwitchAt(docsTab, channel === "stable" ? "Stable" : "Beta");
    await docsTab.close();

    await page.getByRole("button", { name: "Help", exact: true }).click();
    await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
    const about = page.getByRole("dialog", { name: "About DBTableSketch" });
    await expect(about.getByRole("link", { name: "Documentation" })).toHaveAttribute(
      "href",
      `${new URL(page.url()).origin}${docsPath}`,
    );
  });
}
