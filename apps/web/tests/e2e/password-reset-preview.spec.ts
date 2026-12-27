// The states of the password reset's two pages in the design preview (AC-05). The server build runs the
// same pages against the real server in tests/server/password-reset.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/password-reset`;

/** Each state's address and a text only it has. */
const states = [
  { name: "ask", text: "Enter the email of your account" },
  { name: "ask-sent", text: "a mail with a link is on its way" },
  { name: "ask-refused", text: "Enter an email address like name@example.com." },
  { name: "ask-too-often", text: "You can try again in 10 minutes." },
  { name: "email-off", text: "This instance does not send email." },
  { name: "new-password", text: "You are then signed out everywhere" },
  { name: "new-password-refused", text: "Use 12 to 128 characters." },
  { name: "link-missing", text: "This page needs the link from the mail." },
  { name: "link-not-working", text: "This link does not work." },
];

for (const { name, text } of states) {
  test(`AC-05.1 the preview's password reset ${name} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole("main")).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await expectNoAxeViolationsInBothThemes(page, `the password reset ${name}`);
  });
}

for (const path of ["forgot-password", "reset-password"]) {
  test(`AC-05.1 the static build has no /${path}`, async ({ page }) => {
    await page.goto(`${basePath}/${path}`);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
}
