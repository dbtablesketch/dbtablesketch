// Taken out again: finds out why a Shift-click leaves nothing selected on a live diagram.
import { clickHeader } from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import { onlineShopId, openOnlineShop } from "./diagram-steps";
import { refuseLiveConnections } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const isLive of [true, false]) {
  for (const zoom of [0.45, 1]) {
    test(`SE-01.1 diagnosis ${isLive ? "live" : "without live"} at ${zoom}`, async ({
      page,
      request,
    }) => {
      const lines: string[] = [];
      page.on("console", (message) => lines.push(message.text()));
      await shareShopWithMember(page, request, "edit");
      if (!isLive) {
        await refuseLiveConnections(page);
      }
      if (zoom === 1) {
        await page.addInitScript(
          ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
          { key: `dbtablesketch.viewport.${onlineShopId}`, savedView: { x: 48, y: 72, zoom } },
        );
      }
      await openOnlineShop(page);
      await page.evaluate(() => {
        for (const type of ["pointerdown", "pointerup", "click", "keydown", "keyup"]) {
          window.addEventListener(
            type,
            (event) => {
              const target = event.target as Element;
              const shift = (event as MouseEvent).shiftKey;
              console.info(
                `DIAGNOSIS ${type} shift=${shift} on ${target.outerHTML?.slice(0, 160)}`,
              );
            },
            true,
          );
        }
      });
      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
      await page.waitForTimeout(1000);
      const pressed = await page
        .locator('.svelte-flow__node[aria-pressed="true"]')
        .evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.id));
      console.log(
        [`=== live=${isLive} zoom=${zoom} pressed=${pressed}`, ...lines]
          .filter((line) => line.startsWith("===") || line.includes("DIAGNOSIS"))
          .join("\n"),
      );
      expect(pressed.sort()).toEqual(["orders", "users"]);
    });
  }
}
