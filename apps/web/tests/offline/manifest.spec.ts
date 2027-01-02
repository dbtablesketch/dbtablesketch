// The static build's manifest in a browser that can install the app (PG-18.1), and the server these
// tests share.
import { chromium } from "@playwright/test";

import { appBasePath, appVersions } from "./app-versions";
import { expect, test } from "./offline-app-test";

type WebAppManifest = {
  id: string;
  start_url: string;
  scope: string;
  name: string;
  display: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

test("PG-18.1 the static build has a manifest within the app's path, with its icons", async ({
  appServer,
  page,
}) => {
  await page.goto(appServer.appAddress);
  const link = page.locator('link[rel="manifest"]');
  await expect(link).toHaveAttribute("href", `${appBasePath}/manifest.webmanifest`);

  const answer = await page.request.get(`${appBasePath}/manifest.webmanifest`);
  expect(answer.status()).toBe(200);
  const manifest = (await answer.json()) as WebAppManifest;
  expect(manifest).toMatchObject({
    id: `${appBasePath}/`,
    start_url: `${appBasePath}/`,
    scope: `${appBasePath}/`,
    name: "DBTableSketch",
    display: "standalone",
  });
  expect(manifest.icons.map(({ sizes }) => sizes)).toEqual(["192x192", "512x512", "512x512"]);
  for (const { src, sizes } of manifest.icons) {
    // The size the browser reads from the picture itself.
    const pictureSize = await page.evaluate(async (address) => {
      const picture = new Image();
      picture.src = address;
      await picture.decode();
      return `${picture.naturalWidth}x${picture.naturalHeight}`;
    }, src);
    expect(pictureSize, src).toBe(sizes);
  }
});

test("PG-18.1 the browser finds nothing that keeps the app from being installed", async ({
  appServer,
  browserName,
}, testInfo) => {
  test.skip(
    browserName !== "chromium",
    "Only Chromium says what keeps an app from being installed.",
  );
  // A page of a usual test is a private window, where no app can be installed. This one has a folder
  // of its own, in the whole Chromium: the smaller one for tests cannot install apps.
  const context = await chromium.launchPersistentContext(testInfo.outputPath("browser-profile"), {
    channel: "chromium",
  });
  try {
    const page = await context.newPage();
    await page.goto(appServer.appAddress);
    const devTools = await context.newCDPSession(page);
    const manifest = await devTools.send("Page.getAppManifest");
    expect(manifest.url).toBe(`${appServer.appAddress}manifest.webmanifest`);
    expect(manifest.errors).toEqual([]);
    const { installabilityErrors } = await devTools.send("Page.getInstallabilityErrors");
    expect(installabilityErrors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("the tests' server answers a deep link as GitHub Pages does, and changes its version", async ({
  appServer,
  page,
}) => {
  // The page goes on to the app at once, and Firefox then has no answer for the first address.
  const firstAnswer = page.waitForResponse(`**${appBasePath}/tools/sql-formatter`);
  await page.goto(`${appBasePath}/tools/sql-formatter`);
  expect((await firstAnswer).status()).toBe(404);
  await expect(page).toHaveURL(`${appServer.appAddress}tools/sql-formatter`);

  const versionFile = `${appBasePath}/_app/version.json`;
  const readVersion = async () => (await page.request.get(versionFile)).json() as Promise<unknown>;
  expect(await readVersion()).toEqual({ version: appVersions.first.commit });
  appServer.switchTo(appVersions.second.buildFolder);
  expect(await readVersion()).toEqual({ version: appVersions.second.commit });

  appServer.failFile(/version\.json$/);
  expect((await page.request.get(versionFile)).status()).toBe(503);
  appServer.failFile(null);
  expect(appServer.requests).toContainEqual({ path: versionFile, status: 503 });

  const { origin } = appServer;
  await appServer.stop();
  await expect(page.request.get(versionFile)).rejects.toThrow();
  await appServer.start(appVersions.first.buildFolder);
  expect(appServer.origin).toBe(origin);
  expect(await readVersion()).toEqual({ version: appVersions.first.commit });
});
