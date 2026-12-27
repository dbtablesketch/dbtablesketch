// The playground at /draw knows no places (DM-06.7), also for somebody who has teams and folders on the
// same server: nothing of them shows and none of their routes is asked.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { minutesAgo, saveDiagramsInBrowser } from "../e2e/browser-storage";
import { openDiagramSettings } from "../e2e/diagram-settings-steps";
import { expectNoPlacesOnList } from "../e2e/places-pages";
import { setUpThroughApi } from "./account-steps";
import { storeFolder } from "./dashboard-pages";
import { recordRequests, unexpectedRequests } from "./playground-pages";
import { expect, test } from "./server-fixture";
import { createTeam } from "./team-steps";

test("DM-06.7 /draw shows no places, teams or folders, and asks for none", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  await createTeam(page.request, "Shop");
  await storeFolder(page.request, "Billing");
  const requests = recordRequests(page);
  await page.goto("/draw");
  // The app has made its database by then.
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(
    page,
    [{ id: "orders", name: "Orders", dialect: "mysql", tableCount: 0, savedAt: minutesAgo(5) }],
    playgroundDiagrams,
  );
  await page.reload();
  await expectNoPlacesOnList(page);

  await page.goto("/draw/d/orders");
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");
  const settings = await openDiagramSettings(page);
  await expect(settings.locator("[data-diagram-place]")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Move to" })).toHaveCount(0);
  expect(unexpectedRequests(requests, server.origin)).toEqual([]);
});
