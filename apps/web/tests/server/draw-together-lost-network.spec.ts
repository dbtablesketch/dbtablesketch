// Shared drawings of somebody whose network is lost are gone for the others, and there once when it is
// back (RT-09.3), against the real binary, with the network of presence-lost-network.spec.ts.
import { shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import {
  chooseTool,
  draw,
  othersDrawings,
  ownDrawings,
  share,
  shareToggle,
} from "./draw-together-steps";
import { present, presentationBar } from "./follow-steps";
import { openShopForAdmin } from "./live-steps";
import { startNetworkBetween, type NetworkBetween } from "./network-between";
import { wideScreen } from "./presence-steps";
import { expect, test as serverTest } from "./server-fixture";

const test = serverTest.extend<{ network: NetworkBetween }>({
  network: async ({ server }, use) => {
    const network = await startNetworkBetween(server.origin);
    await use(network);
    await network.close();
  },
});

test.use({ viewport: wideScreen });

test("RT-09.3 a lost network takes the drawings away within 60 seconds, and they are there once when it is back", async ({
  page,
  request,
  browser,
  network,
}) => {
  test.setTimeout(180_000);
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, network.origin);
  await present(adminPage);
  await present(page);
  for (const somebody of [adminPage, page]) {
    await share(somebody);
    await chooseTool(somebody, "Pen");
    await draw(somebody, [
      { x: 400, y: 300 },
      { x: 560, y: 340 },
    ]);
  }
  await expect(othersDrawings(page)).toHaveCount(1);
  await expect(othersDrawings(adminPage)).toHaveCount(1);

  network.lose();
  // Drawn without a network, by somebody who cannot know it yet.
  await draw(adminPage, [
    { x: 400, y: 480 },
    { x: 560, y: 520 },
  ]);
  await expect(ownDrawings(adminPage)).toHaveCount(2);
  await expect(othersDrawings(page)).toHaveCount(0, { timeout: 60_000 });
  const sharers = presentationBar(page).locator("[data-drawing-sharers]");
  await expect(sharers).toHaveCount(0);

  network.comeBack();
  await adminPage.evaluate(() => window.dispatchEvent(new Event("online")));
  // The browser tries again by itself, after 30 seconds at the latest.
  await expect(othersDrawings(page)).toHaveCount(2, { timeout: 40_000 });
  await expect(page.locator("[data-others-drawings]")).toHaveCount(1);
  await expect(sharers).toHaveText(`${admin.name} shares their drawings`);
  // The toggle stayed on, and what the other one drew is there once too.
  await expect(shareToggle(adminPage)).toHaveAttribute("aria-pressed", "true");
  await expect(othersDrawings(adminPage)).toHaveCount(1);
  await expect(adminPage.locator("[data-others-drawings]")).toHaveCount(1);
  // What is drawn from now on goes the usual way.
  await draw(adminPage, [
    { x: 400, y: 620 },
    { x: 560, y: 640 },
  ]);
  await expect(othersDrawings(page)).toHaveCount(3);
  await adminPage.context().close();
});
