// The invitation page's states in the design preview (TM-01.3 to TM-01.5, TM-06.2, SV-10.2). The server build runs the
// same page against the real server in tests/server/team-invitation.spec.ts,
// tests/server/guests.spec.ts and tests/server/users-invite.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { pressTab } from "./browser-abilities";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/invitation`;

/** Each state's address and a text only it has. */
const states = [
  { name: "signed-out", text: "or create an account for it" },
  { name: "signed-in", text: "You are signed in as bea@example.com." },
  { name: "other-account", text: "you are signed in as ada@example.com" },
  { name: "not-found", text: "This invitation does not work." },
  { name: "sign-up-closed", text: "Creating an account is closed on this server" },
  { name: "diagram-signed-out", text: "Ada Admin invited you to the diagram Online shop." },
  { name: "diagram-signed-in", text: "Can comment" },
  { name: "instance-signed-out", text: "Ada Admin invited you to DBTableSketch" },
  { name: "instance-signed-in", text: "You have an account already" },
  { name: "instance-other-account", text: "This invitation makes one for bea@example.com." },
];

async function expectNoSidewaysScrolling(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
}

for (const { name, text } of states) {
  test(`TM-01.3 TM-06.2 SV-10.2 the preview's ${name} invitation fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole("main")).toContainText(text);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the ${name} invitation`);
  });
}

test("TM-01.3 TM-01.5 the preview's Create account leads to Join with the keyboard alone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(previewAddress);
  await page.getByRole("button", { name: "Create account" }).press("Enter");
  await expect(page.getByLabel("Name")).toBeFocused();
  await expect(page.getByLabel("Email", { exact: true })).not.toBeEditable();
  await expectNoSidewaysScrolling(page);
  await expectNoAxeViolationsInBothThemes(page, "the form");
  await page.keyboard.type("Bea Member");
  await page.keyboard.press("Enter");
  await expect(page.getByText("You are signed in as bea@example.com.")).toBeFocused();
  await pressTab(page);
  await expect(page.getByRole("button", { name: "Join", exact: true })).toBeFocused();
});

test("TM-06.2 the preview's invitation to a diagram has Open the diagram and names no team", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/diagram-signed-in`);
  await expect(page.getByRole("heading", { name: "Open Online shop" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/team/i);
  await expect(page.getByRole("button", { name: "Join", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Open the diagram" }).click();
  await expect(page).toHaveURL(/\/d\/online-shop\?show=can-comment$/);
});

test("SV-10.2 the preview's invitation to the instance has Create account only", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/instance-signed-out`);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Create account" }).press("Enter");
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Bea Member");
  await page.keyboard.press("Enter");
  await expect(page).not.toHaveURL(/invitation/);
});

test("TM-01.4 the preview's Sign out leads to Sign in and Create account", async ({ page }) => {
  await page.goto(`${previewAddress}/other-account`);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
});

test("TM-01.3 the static build has no invitation page", async ({ page }) => {
  await page.goto(`${basePath}/invite`);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.getByText("Not Found", { exact: true })).toBeVisible();
});
