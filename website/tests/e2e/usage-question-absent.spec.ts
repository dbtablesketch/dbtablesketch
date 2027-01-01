// A build without the IDs, as every pull request's is, has no usage analytics (WS-11.1). Runs on
// fixture builds, which never get the IDs, also where the site itself is built for a deploy.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

// A visitor who has not answered yet, so a question would show.
test.use({ storageState: { cookies: [], origins: [] } });

test("WS-11.1 a build without the IDs asks nothing and loads no code of it", async ({
  page,
  context,
}) => {
  const requestedAddresses: string[] = [];
  page.on("request", (request) => requestedAddresses.push(request.url()));
  for (const path of ["/", "/privacy/"]) {
    await page.goto(`${basePath}${path}`, { waitUntil: "networkidle" });
    // Longer than the question waits for an idle page.
    await page.evaluate(
      () => new Promise<void>((resolve) => requestIdleCallback(() => resolve(), { timeout: 4000 })),
    );
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[data-usage-question]")).toHaveCount(0);
  }
  await expect(page.locator("main")).toContainText("do not use Google Analytics");
  await expect(page.getByRole("button", { name: /count/i })).toHaveCount(0);

  const ownOrigin = new URL(page.url()).origin;
  expect(requestedAddresses.filter((address) => new URL(address).origin !== ownOrigin)).toEqual([]);
  const scriptAddresses = [...new Set(requestedAddresses)].filter((address) =>
    new URL(address).pathname.endsWith(".js"),
  );
  expect(scriptAddresses.length).toBeGreaterThan(0);
  for (const address of scriptAddresses) {
    const script = await (await context.request.get(address)).text();
    expect(script, address).not.toContain("googletagmanager.com");
  }
  expect(await context.cookies()).toEqual([]);
});
