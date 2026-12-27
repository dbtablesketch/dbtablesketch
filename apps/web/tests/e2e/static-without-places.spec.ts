// The static build knows no places (DM-06.7): no teams, folders, invitations or access on its list or in
// Diagram settings, and none of a server's routes is asked.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { openDiagramSettings } from "./diagram-settings-steps";
import { expectNoPlacesOnList } from "./places-pages";

test("DM-06.7 the static build shows no places, teams or folders, and asks no server for them", async ({
  page,
}) => {
  const apiRequests: string[] = [];
  page.context().on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (/(^|\/)api\//.test(pathname)) {
      apiRequests.push(`${request.method()} ${pathname}`);
    }
  });
  await page.goto(`${basePath}/`);
  // The app has made its database by then.
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, [
    { id: "orders", name: "Orders", dialect: "mysql", tableCount: 0, savedAt: minutesAgo(5) },
  ]);
  // Addresses of places on a server name nothing here.
  for (const query of ["", "?team=shop&folder=billing", "?shared=true"]) {
    await page.goto(`${basePath}/${query}`);
    await expectNoPlacesOnList(page);
  }

  await page.goto(`${basePath}/d/orders`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");
  const settings = await openDiagramSettings(page);
  await expect(settings.locator("[data-diagram-place]")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Move to" })).toHaveCount(0);
  expect(apiRequests).toEqual([]);
});
