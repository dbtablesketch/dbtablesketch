// The Email section's states in the design preview (SV-11). The server build runs the same section
// against the real server in tests/server/settings-email.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/email`;

/** Each state's address and a text only it has. */
const states = [
  { name: "off", text: "Turn email on and save first." },
  { name: "no-public-url", text: "Set DBTABLESKETCH_PUBLIC_URL on the server" },
  { name: "on", text: "A password is saved." },
  { name: "environment", text: "Set by the environment." },
  { name: "password-again", text: "the password must be entered again" },
  { name: "test-sent", text: "The mail server took a test email to ada@example.com." },
  { name: "test-failed-connect", text: "connecting failed" },
  { name: "test-failed-tls", text: "securing the connection failed" },
  { name: "test-failed-sign-in", text: "signing in failed" },
  { name: "test-failed-send", text: "550 5.7.1 Sender address not allowed" },
];

for (const { name, text } of states) {
  test(`SV-11.1 the preview's Email section ${name} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole("region", { name: "Email" })).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await expectNoAxeViolationsInBothThemes(page, `the Email section ${name}`);
  });
}
