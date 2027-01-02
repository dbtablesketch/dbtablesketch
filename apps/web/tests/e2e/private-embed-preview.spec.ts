// The states of a private diagram's embed and of its window in the design preview (SH-05). The server
// build runs the same pages against the real server in tests/server/private-embed.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { checkEmbedFitsASmallFrame, expectEmbed, openInApp } from "./embed-pages";
import { expectFrameMessage, frameButton, noAccessTitle, signInTitle } from "./private-embed-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/private-embed`;

/** Each state's address and a text only it has. */
const states = [
  { name: "signed-out", text: signInTitle },
  { name: "connecting", text: "Go on in the window that opened." },
  { name: "window-blocked", text: "The browser did not open the sign-in window." },
  { name: "no-access", text: noAccessTitle },
  { name: "window-connecting", text: "This window closes by itself." },
  { name: "window-connected", text: "You can close this window." },
  { name: "window-no-access", text: "The account you are signed in with cannot open it." },
  { name: "window-not-connected", text: "The server could not be reached." },
  { name: "window-opened-alone", text: "Nothing to show here" },
];

for (const { name, text } of states) {
  test(`SH-05.3 the preview's private embed ${name} fits a narrow frame, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole("main")).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await expectNoAxeViolationsInBothThemes(page, `the private embed ${name}`);
  });
}

test("SH-05.3 the preview's private embed shows the diagram with the public embed's bar", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/shown`);
  await expectEmbed(page.mainFrame(), "Online shop");
  await expect(openInApp(page.mainFrame())).toHaveAttribute("href", /\/d\/online-shop$/);
  await expectNoAxeViolationsInBothThemes(page, "the private embed's diagram");
  await checkEmbedFitsASmallFrame(page, page.mainFrame());
});

test("SH-05.3 the preview's Sign in shows that a window is open", async ({ page }) => {
  await page.goto(previewAddress);
  await expectFrameMessage(page.mainFrame(), signInTitle);
  // By key, since in Safari a clicked button has no focus that could go on.
  await frameButton(page.mainFrame(), "Sign in").press("Enter");
  await expect(page.getByRole("status")).toHaveText("Go on in the window that opened.");
  await expect(frameButton(page.mainFrame(), "Show the window")).toBeFocused();
});

for (const path of ["embed/d/online-shop", "connect-embed"]) {
  test(`SH-05.2 the static build has no /${path}`, async ({ page }) => {
    await page.goto(`${basePath}/${path}`);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
}
