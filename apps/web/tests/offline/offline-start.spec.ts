// The app starts from the files its worker keeps (PG-18.2), with the site gone.
import { expect, test } from "./offline-app-test";
import { waitForWorker } from "./offline-app-steps";

test("PG-18.2 the start page opens after the tab was closed and the server stopped", async ({
  appServer,
  context,
  page,
}) => {
  await page.goto(appServer.appAddress);
  await waitForWorker(page);
  await page.close();
  await appServer.stop();

  const offlinePage = await context.newPage();
  const answer = await offlinePage.goto(appServer.appAddress);
  expect(answer?.fromServiceWorker()).toBe(true);
  await expect(offlinePage.getByRole("button", { name: "New diagram" }).first()).toBeVisible();
  // All of the code that loads on demand is there too.
  await expect(offlinePage.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
});
