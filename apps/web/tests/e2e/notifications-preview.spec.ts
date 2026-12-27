// The states of the pages about a person's emails in the design preview (AC-06). The server build runs
// the same pages against the real server in tests/server/confirm-email.spec.ts and notifications.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/notifications`;

/** Each state's address, a text only it has, and the criterion it is about. */
const states = [
  { criterion: "AC-06.5", name: "settings", text: "Diagrams shared with you" },
  { criterion: "AC-06.5", name: "settings-saved", text: "Saved." },
  { criterion: "AC-06.5", name: "settings-failed", text: "Could not reach the server." },
  { criterion: "AC-06.5", name: "settings-not-confirmed", text: "is not confirmed." },
  { criterion: "AC-06.1", name: "account-confirmed", text: "ada@example.com is confirmed." },
  { criterion: "AC-06.1", name: "account-not-confirmed", text: "Send confirmation" },
  { criterion: "AC-06.1", name: "account-sent", text: "An email with a link is on its way" },
  { criterion: "AC-06.1", name: "account-too-often", text: "You can try again in 10 minutes." },
  { criterion: "AC-06.1", name: "confirm-signed-out", text: "Sign in with the account" },
  { criterion: "AC-06.1", name: "confirm-done", text: "ada@example.com is confirmed." },
  { criterion: "AC-06.1", name: "confirm-not-working", text: "This link does not work for" },
  { criterion: "AC-06.1", name: "confirm-link-missing", text: "This page needs the link" },
  { criterion: "AC-06.1", name: "confirm-failed", text: "Your email could not be confirmed." },
  { criterion: "AC-06.6", name: "unsubscribe", text: "Stop getting an email" },
  { criterion: "AC-06.6", name: "unsubscribe-done", text: "You no longer get an email" },
  { criterion: "AC-06.6", name: "unsubscribe-failed", text: "Could not reach the server." },
  { criterion: "AC-06.6", name: "unsubscribe-not-working", text: "This link does not work." },
  { criterion: "AC-06.6", name: "unsubscribe-link-missing", text: "This page needs the link" },
];

for (const { criterion, name, text } of states) {
  test(`${criterion} the preview's ${name} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole("main")).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await expectNoAxeViolationsInBothThemes(page, `the notifications preview ${name}`);
  });
}

for (const path of ["confirm-email", "unsubscribe", "settings/notifications"]) {
  test(`AC-06.1 the static build has no /${path}`, async ({ page }) => {
    await page.goto(`${basePath}/${path}`);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
}
