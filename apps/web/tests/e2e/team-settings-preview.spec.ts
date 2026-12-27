// The team pages' states in the design preview (TM-02.6). The server build runs the same pages against
// the real server in tests/server/team-settings.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/teams`;

/** Each state's address and a text only it has. */
const states = [
  { name: "list", text: "Data platform" },
  { name: "no-teams", text: "You are in no team yet." },
  { name: "member", text: "Your role: Member" },
  { name: "admin", text: "Your role: Admin" },
  { name: "owner", text: "Your role: Owner" },
];

async function expectNoSidewaysScrolling(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
}

for (const { name, text } of states) {
  test(`TM-02.6 the preview's team page ${name} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole("main")).toContainText(text);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the team page ${name}`);
  });
}

test("TM-02.6 the preview's Invite shows a link once, and its dialogs fit a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${previewAddress}/admin`);
  await page.getByRole("button", { name: "Invite", exact: true }).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await expectNoAxeViolationsInBothThemes(page, "the dialog of inviting");
  await page.keyboard.type("eve@example.com");
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Link", { exact: true })).toHaveValue(/#sample-link$/);
  await expectNoSidewaysScrolling(page);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("region", { name: "Pending invitations" })).toContainText(
    "eve@example.com",
  );
});

test("TM-01.8 TM-02.4 the preview's owner reads why they cannot leave and what a deletion takes", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/owner`);
  await page.getByRole("button", { name: "Leave team" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Make another member an owner first, or delete the team.");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Delete team" }).click();
  await expect(dialog).toContainText(
    "This deletes the team and its 12 diagrams. This cannot be undone.",
  );
});

test("TM-02.6 the static build has no team pages", async ({ page }) => {
  for (const address of [
    "/settings/teams",
    "/settings/teams/some-team",
    "/settings/teams/some-team/groups",
  ]) {
    await page.goto(`${basePath}${address}`);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  }
});
