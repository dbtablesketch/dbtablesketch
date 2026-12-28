// Somebody whose network is lost is gone for the others, and there once when it is back (RT-02.8),
// against the real binary. The admin's browser reaches the server through a network that the test
// takes away without closing a connection, so only the server's own pings can tell.
import { shareShopWithMember } from "./access-steps";
import { admin, member } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import { openShopForAdmin } from "./live-steps";
import { startNetworkBetween, type NetworkBetween } from "./network-between";
import {
  avatarNamed,
  avatars,
  otherPointers,
  outlineOf,
  pointAt,
  selectTable,
  wideScreen,
} from "./presence-steps";
import { expect, test as serverTest } from "./server-fixture";

const test = serverTest.extend<{ network: NetworkBetween }>({
  network: async ({ server }, use) => {
    const network = await startNetworkBetween(server.origin);
    await use(network);
    await network.close();
  },
});

test.use({ viewport: wideScreen });

test("RT-02.8 a lost network takes somebody away within 60 seconds, and they are there once when it is back", async ({
  page,
  request,
  browser,
  network,
}) => {
  test.setTimeout(180_000);
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, network.origin);
  await selectTable(adminPage, "users");
  await expect(avatars(page)).toHaveText(["AA"]);
  await expect(outlineOf(page, "users")).toHaveCount(1);

  network.lose();
  await expect(avatars(page)).toHaveCount(0, { timeout: 60_000 });
  await expect(outlineOf(page, "users")).toHaveCount(0);
  await expect(otherPointers(page)).toHaveCount(0);

  network.comeBack();
  await adminPage.evaluate(() => window.dispatchEvent(new Event("online")));
  // The browser tries again by itself, after 30 seconds at the latest.
  await expect(avatars(page)).toHaveText(["AA"], { timeout: 40_000 });
  await expect(avatarNamed(page, `${admin.name}, editing`)).toBeVisible();
  await expect(avatarNamed(adminPage, `${member.name}, editing`)).toBeVisible();
  await expect(avatars(adminPage)).toHaveCount(1);
  // One connection, so one pointer and one outline.
  await expect(outlineOf(page, "users")).toHaveCount(1);
  await pointAt(adminPage, { x: 150, y: 120 });
  await expect(otherPointers(page)).toHaveCount(1);
  await adminPage.context().close();
});
