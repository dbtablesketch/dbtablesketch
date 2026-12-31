// PG-10.1: the static app is deployed under /dbtablesketch/app/, and deep links to /dbtablesketch/app/d/<id> load the editor, served the way GitHub Pages serves it (or the live site with SITE_URL).
import { expect } from "@playwright/test";

import { siteOrigin } from "../../playwright.config";
import { createDiagramInApp, expectAppAtDeepLinkDiagram, expectPathname } from "./app-deep-links";
import { test } from "./checkout-site";

test.describe("the app on Pages", () => {
  test("PG-10.1 the static app loads under /dbtablesketch/app/ with its code from there", async ({
    checkoutPath,
    page,
  }) => {
    const scriptPaths: string[] = [];
    page.on("request", (request) => {
      const requestUrl = new URL(request.url());
      // Scripts the host adds from elsewhere (the custom domain's analytics) are not the app's code.
      if (request.resourceType() === "script" && requestUrl.origin === siteOrigin) {
        scriptPaths.push(requestUrl.pathname);
      }
    });
    await page.goto(`${checkoutPath}/app/`);
    await expectPathname(page, `${checkoutPath}/app/`);
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
    expect(scriptPaths.length).toBeGreaterThan(0);
    expect(scriptPaths.filter((path) => !path.startsWith(`${checkoutPath}/app/`))).toEqual([]);
  });

  test("PG-10.1 a deep link to /dbtablesketch/app/d/<id> loads the editor in a new tab and after a reload", async ({
    checkoutPath,
    page,
  }) => {
    const diagramId = await createDiagramInApp(page, checkoutPath);
    const deepLinkPage = await page.context().newPage();
    await deepLinkPage.goto(`${checkoutPath}/app/d/${diagramId}`);
    await expectAppAtDeepLinkDiagram(deepLinkPage);
    await expectPathname(deepLinkPage, `${checkoutPath}/app/d/${diagramId}`);

    await deepLinkPage.reload();
    await expectAppAtDeepLinkDiagram(deepLinkPage);
    await expectPathname(deepLinkPage, `${checkoutPath}/app/d/${diagramId}`);
  });

  test("VH-03.1 a deep link to a version's page opens the app at it", async ({
    checkoutPath,
    page,
  }) => {
    const diagramId = await createDiagramInApp(page, checkoutPath);
    const versionPath = `${checkoutPath}/app/d/${diagramId}/versions/no-such-version`;
    await page.goto(versionPath);
    await expect(page.getByText("This version is not in this browser")).toBeVisible();
    await expectPathname(page, versionPath);
    await expect(page.getByTestId("not-found-title")).toHaveCount(0);
  });

  test("IM-12.1 TL-01.1 AL-01.1 the tools pages open directly under /dbtablesketch/app/tools", async ({
    checkoutPath,
    page,
  }) => {
    for (const [path, title] of [
      ["tools", "Tools"],
      ["tools/sql-to-diagram", "SQL to diagram"],
      ["tools/dbml-to-diagram", "DBML to diagram"],
      ["tools/sql-formatter", "SQL formatter"],
      ["tools/ai-prompts", "AI prompts"],
    ]) {
      await page.goto(`${checkoutPath}/app/${path}`);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expectPathname(page, `${checkoutPath}/app/${path}`);
    }
  });

  test("PG-10.1 a deep link to a diagram this browser does not have opens the app, not the website's not found page", async ({
    checkoutPath,
    page,
  }) => {
    await page.goto(`${checkoutPath}/app/d/no-such-diagram`);
    await expect(page.getByText("This diagram is not in this browser")).toBeVisible();
    await expectPathname(page, `${checkoutPath}/app/d/no-such-diagram`);
    await expect(page.getByTestId("not-found-title")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Back to your diagrams" })).toBeVisible();
  });
});
