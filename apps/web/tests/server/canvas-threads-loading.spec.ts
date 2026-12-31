// What the editor asks for and loads for canvas threads (DS-13.6), against the real binary: the pins come
// with the numbers, and the bubble with the first pin that is opened.
import type { Page } from "@playwright/test";

import {
  bubbleMessage,
  openPin,
  pinNamed,
  startCanvasThreadThroughApi,
} from "./canvas-thread-steps";
import { onlineShopId, storeOnlineShop } from "./diagram-steps";
import { openWholeShop, orders } from "./discussed-shop";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

/** The texts of the scripts that the page loaded, from now on. */
function followScripts(page: Page): () => Promise<string[]> {
  const texts: Promise<string>[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".js")) {
      texts.push(response.text().catch(() => ""));
    }
  });
  return () => Promise.all(texts);
}

test("DS-13.6 the pins come with the numbers, and the bubble is loaded when a pin is opened", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, { x: 200, y: 130 });
  const requests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && pathname.includes("/discussions")) {
      requests.push(`${request.method()} ${pathname}`);
    }
  });
  const loadedScripts = followScripts(page);
  // The attribute as an element is given it, and as others look for it.
  const hasBubble = async () =>
    (await loadedScripts()).some((text) => text.includes("data-thread-bubble"));
  await openWholeShop(page);
  await expect(pinNamed(page, /about table orders/)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(new Set(requests)).toEqual(
    new Set([`GET /api/diagrams/${onlineShopId}/discussions/summary`]),
  );
  expect(await hasBubble()).toBe(false);

  await openPin(page, /about table orders/);
  await expect(bubbleMessage(page, "Why two totals?")).toBeVisible();
  expect(await hasBubble()).toBe(true);
});
