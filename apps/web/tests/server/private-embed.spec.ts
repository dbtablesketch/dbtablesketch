// The embed of a private diagram on the server build, against the real binary (SH-05): in a page of
// another site, whose frames get no cookie of the server and may store nothing, with the window that
// signs in. `page` is signed in; visitors come in browsers of their own.
import type { BrowserContext, Frame, Page } from "@playwright/test";

import { checkEmbedCanBeLookedAt, expectEmbed, openInApp } from "../e2e/embed-pages";
import {
  expectFrameMessage,
  frameButton,
  noAccessTitle,
  openConnectWindow,
  signInTitle,
} from "../e2e/private-embed-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { removeLevel, shareShopWithMember } from "./access-steps";
import { admin, placesKeeping } from "./account-steps";
import { onlineShopId, storeOnlineShop } from "./diagram-steps";
import { type EmbeddingSite, frameNamed, startEmbeddingSite } from "./embedding-site";
import { expect, type RunningServer, test as serverTest } from "./server-fixture";
import { checkEveryMilliseconds, openVisitorPage, recordApiRequests } from "./sharing-steps";

const embedPath = `/embed/d/${onlineShopId}`;
const connectPath = `/connect-embed?diagram_id=${onlineShopId}`;
const tokenPath = `/api/diagrams/${onlineShopId}/embed-tokens`;

/** With another site's page that frames the private embed. */
const test = serverTest.extend<{ site: EmbeddingSite }>({
  site: async ({ server }, use) => {
    const site = await startEmbeddingSite({ private: `${server.origin}${embedPath}` });
    await use(site);
    await site.close();
  },
});

test.use({ viewport: { width: 1600, height: 1000 } });

/** Frames throw at storage, as when the browser blocks third-party cookies; windows work. */
async function blockStorageInFrames(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    if (window === window.top) {
      return;
    }
    const refuse = () => {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    };
    for (const name of ["localStorage", "sessionStorage", "indexedDB"]) {
      Object.defineProperty(window, name, { configurable: true, get: refuse });
    }
    Object.defineProperty(document, "cookie", { configurable: true, get: refuse, set: refuse });
  });
}

/** Opens the other site's page and returns its frame, which asks to sign in. */
async function openFrame(page: Page, site: EmbeddingSite): Promise<Frame> {
  await page.goto(site.origin);
  const frame = await frameNamed(page, "private");
  await expectFrameMessage(frame, signInTitle);
  return frame;
}

async function signInInWindow(connectWindow: Page, server: RunningServer): Promise<void> {
  const signInAddress = `${server.origin}/login?next=${connectPath}`;
  await expect.poll(() => decodeURIComponent(connectWindow.url())).toBe(signInAddress);
  await connectWindow.getByLabel("Email").fill(admin.email);
  await connectWindow.getByLabel("Password").fill(admin.password);
  await connectWindow.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function expectClosed(connectWindow: Page): Promise<void> {
  await expect.poll(() => connectWindow.isClosed()).toBe(true);
}

test("SH-05.3 a signed-in person sees the diagram in another site's page after one click", async ({
  page,
  site,
  server,
}) => {
  await storeOnlineShop(page);
  await blockStorageInFrames(page.context());
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const sent = recordApiRequests(page);
  const frame = await openFrame(page, site);
  expect(sent).toEqual([]);
  await expectClosed(await openConnectWindow(page, frame));
  await expectEmbed(frame, "Online shop");
  await checkEmbedCanBeLookedAt(page, frame);
  expect(await openInApp(frame).evaluate((link: HTMLAnchorElement) => link.href)).toBe(
    `${server.origin}/d/${onlineShopId}`,
  );
  // The window's own requests are not this page's.
  expect(new Set(sent)).toEqual(new Set([`GET /api/embedded-diagrams/${onlineShopId}`]));
  expect(errors).toEqual([]);
});

test("SH-05.3 a signed-out person signs in in the window and sees the diagram", async ({
  page,
  browser,
  site,
  server,
}) => {
  await storeOnlineShop(page);
  const visitor = await openVisitorPage(browser, server.origin);
  await blockStorageInFrames(visitor.context());
  const frame = await openFrame(visitor, site);
  const connectWindow = await openConnectWindow(visitor, frame);
  await signInInWindow(connectWindow, server);
  await expectClosed(connectWindow);
  await expectEmbed(frame, "Online shop");

  // The token was in the page's memory only, so the page asks again when it is loaded again.
  await visitor.reload();
  const reloadedFrame = await frameNamed(visitor, "private");
  await expectFrameMessage(reloadedFrame, signInTitle);
  await expectClosed(await openConnectWindow(visitor, reloadedFrame));
  await expectEmbed(reloadedFrame, "Online shop");
});

test("SH-05.3 a window closed without signing in can be opened again", async ({
  page,
  browser,
  site,
  server,
}) => {
  await storeOnlineShop(page);
  const visitor = await openVisitorPage(browser, server.origin);
  const frame = await openFrame(visitor, site);
  const firstWindow = await openConnectWindow(visitor, frame);
  await expect(frameButton(frame, "Show the window")).toBeVisible();
  await firstWindow.close();
  const secondWindow = await openConnectWindow(visitor, frame);
  await signInInWindow(secondWindow, server);
  await expectEmbed(frame, "Online shop");
});

test("SH-05.3 a browser that opens no window is told so in the frame", async ({ page, site }) => {
  await storeOnlineShop(page);
  const frame = await openFrame(page, site);
  await frame.evaluate(() => {
    window.open = () => null;
  });
  await frameButton(frame, "Sign in").click();
  await expect(frame.getByRole("status")).toContainText("Allow pop-ups for this page");
  await expect(frameButton(frame, "Sign in")).toBeVisible();
});

test("SH-05.4 the token is in no address and in no storage of the browser", async ({
  page,
  site,
}) => {
  await storeOnlineShop(page);
  const addresses: string[] = [];
  const tokens = new Set<string>();
  page.context().on("request", (request) => {
    addresses.push(request.url(), request.headers()["referer"] ?? "");
    const authorization = request.headers()["authorization"];
    if (authorization !== undefined) {
      tokens.add(authorization.replace("Bearer ", ""));
    }
  });
  const frame = await openFrame(page, site);
  await expectClosed(await openConnectWindow(page, frame));
  await expectEmbed(frame, "Online shop");
  expect(tokens.size).toBe(1);
  const [token = ""] = tokens;
  // Compared to true and false, so a failure prints no token.
  expect(/^[0-9a-f]{64}$/.test(token)).toBe(true);
  expect(addresses.some((address) => address.includes(token))).toBe(false);
  expect(page.frames().some((shownFrame) => shownFrame.url().includes(token))).toBe(false);
  expect(await placesKeeping(frame, token)).toEqual([]);
  // The window's own storage, which every page of the server shares.
  const serverPage = await page.context().newPage();
  await serverPage.goto("/");
  expect(await placesKeeping(serverPage, token)).toEqual([]);
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.value.includes(token))).toBe(false);
});

test("SH-05.4 a page of another site that opens the window receives no message", async ({
  page,
  site,
  server,
}) => {
  await storeOnlineShop(page);
  await page.goto(site.origin);
  const tokenAnswer = page
    .context()
    .waitForEvent("response", (response) => new URL(response.url()).pathname === tokenPath);
  const opening = page.waitForEvent("popup");
  await page.evaluate((address) => {
    const received: string[] = [];
    Object.assign(window, { received });
    window.addEventListener("message", (event) => received.push(event.origin));
    window.open(address, "_blank", "popup");
  }, `${server.origin}${connectPath}`);
  const connectWindow = await opening;
  expect((await tokenAnswer).status()).toBe(201);
  await expectClosed(connectWindow);
  expect(await page.evaluate(() => (window as unknown as { received: string[] }).received)).toEqual(
    [],
  );
});

test("SH-05.4 the window opened by itself makes no token and says what it is for", async ({
  page,
}) => {
  await storeOnlineShop(page);
  const sent = recordApiRequests(page);
  await page.goto(connectPath);
  await expect(page.getByRole("heading", { name: "Nothing to show here" })).toBeVisible();
  expect(sent).not.toContain(`POST ${tokenPath}`);
  await expectNoAxeViolationsInBothThemes(page, "the window opened by itself");
});

test("SH-05.6 access taken away is said at the next check, and in the window", async ({
  page,
  request,
  site,
}) => {
  const memberId = await shareShopWithMember(page, request, "view");
  await page.clock.install();
  const frame = await openFrame(page, site);
  await expectClosed(await openConnectWindow(page, frame));
  await expectEmbed(frame, "Online shop");
  await removeLevel(request, memberId);
  await page.clock.runFor(checkEveryMilliseconds);
  await expectFrameMessage(frame, noAccessTitle);

  const reopenedFrame = await openFrame(page, site);
  const connectWindow = await openConnectWindow(page, reopenedFrame);
  await expect(connectWindow.getByRole("heading", { name: noAccessTitle })).toBeVisible();
  await expectFrameMessage(reopenedFrame, signInTitle);
  // The window may be gone before the click has its answer, which is what the click is for.
  await connectWindow
    .getByRole("button", { name: "Close window" })
    .click()
    .catch((error: unknown) => {
      if (!connectWindow.isClosed()) {
        throw error;
      }
    });
  await expectClosed(connectWindow);
});

test("SH-05.6 signed out meanwhile, the frame asks to sign in again and then shows the diagram", async ({
  page,
  site,
  server,
}) => {
  await storeOnlineShop(page);
  await page.clock.install();
  const frame = await openFrame(page, site);
  await expectClosed(await openConnectWindow(page, frame));
  await expectEmbed(frame, "Online shop");
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
  await page.clock.runFor(checkEveryMilliseconds);
  await expectFrameMessage(frame, signInTitle);
  await signInInWindow(await openConnectWindow(page, frame), server);
  await expectEmbed(frame, "Online shop");
});

test("SH-05.2 SH-05.3 axe finds nothing on the embed, signed out and with the diagram", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await page.goto(embedPath);
  const frame = page.mainFrame();
  await expectFrameMessage(frame, signInTitle);
  await expectNoAxeViolationsInBothThemes(page, "the signed-out private embed");
  await expectClosed(await openConnectWindow(page, frame));
  await expectEmbed(frame, "Online shop");
  await expectNoAxeViolationsInBothThemes(page, "the private embed's diagram");
});
