// The docs of a signed-in person follow the live connection (RT-04.2), against the real binary. The page
// is a member who may only look; `request` is the team's owner. No clock is moved, so a change that
// shows did not come from the question every 30 seconds.
import { docsHeading } from "../e2e/docs-public-pages";
import { removeLevel, shareShopWithMember } from "./access-steps";
import { onlineShopId, renameDiagram } from "./diagram-steps";
import { followLiveConnection, openShopForAdmin } from "./live-steps";
import { expect, test } from "./server-fixture";
import { saveWithGiftCards } from "./sharing-steps";

/** Low enough that a table's page scrolls. */
test.use({ viewport: { width: 1600, height: 500 } });

test("RT-04.2 the docs follow every change with view, keep their place, and end with the access", async ({
  page,
  request,
  browser,
  server,
}) => {
  const memberId = await shareShopWithMember(page, request, "view");
  const connection = await followLiveConnection(page);
  await page.goto(`/d/${onlineShopId}/docs/orders`);
  await expect(docsHeading(page.mainFrame(), "orders")).toBeVisible();
  await expect.poll(() => connection.hasJoined()).toBe(true);

  // A whole save, and a change in somebody's editor. The new column is below what is looked at.
  await page.evaluate(() => window.scrollTo(0, 120));
  const readPlace = () => page.evaluate(() => window.scrollY);
  expect(await readPlace()).toBe(120);
  await saveWithGiftCards(request);
  await expect(page.locator('[id="column-gift_code"]')).toHaveCount(1);
  expect(await readPlace()).toBe(120);

  const adminPage = await openShopForAdmin(browser, server.origin);
  await renameDiagram(adminPage, "Corner shop");
  await expect(page).toHaveTitle(/Corner shop/);
  await expect(docsHeading(page.mainFrame(), "orders")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/d/${onlineShopId}/docs/orders$`));
  expect(connection.sentBatches).toEqual([]);

  await removeLevel(request, memberId);
  await expect(page.getByText("This diagram is not on this server")).toBeVisible();
  await adminPage.context().close();
});
