// The Email section of /settings/instance (SV-11.1 to SV-11.4, the page half) against the real binary
// and a mail server inside the test. The password is built at run time.
import type { APIRequestContext, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  openInstanceSettings,
  openSignUpThroughApi,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { startFakeMailServer } from "./fake-mail-server";
import { expect, test } from "./server-fixture";

const emailPath = "/api/instance/email";
const mailPassword = "mail server ".repeat(2);

/** Settings with a username, whose mail server nothing in these tests connects to. */
const settingsWithPassword = {
  enabled: true,
  host: "smtp.example.com",
  port: 587,
  security: "starttls",
  username: "diagrams",
  password: mailPassword,
  sender_address: "diagrams@example.com",
};

function emailSection(page: Page) {
  return page.getByRole("region", { name: "Email" });
}

function saveButton(page: Page) {
  return emailSection(page).getByRole("button", { name: "Save email settings" });
}

function testButton(page: Page) {
  return emailSection(page).getByRole("button", { name: "Send a test email" });
}

async function openEmailSection(page: Page, request: APIRequestContext): Promise<void> {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openInstanceSettings(page);
  await expect(emailSection(page).getByRole("switch", { name: "Send email" })).toBeVisible();
}

async function readEmailSettings(request: APIRequestContext): Promise<Record<string, unknown>> {
  const answer = await request.get(emailPath);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as Record<string, unknown>;
}

test.describe("with a public URL", () => {
  test.use({ hasPublicUrl: true });

  test("SV-11.1 SV-11.4 the admin saves the mail server, tests it and turns email off", async ({
    page,
    request,
  }) => {
    const mailServer = await startFakeMailServer();
    try {
      await openEmailSection(page, request);
      const section = emailSection(page);
      await expect(section.getByRole("switch", { name: "Send email" })).not.toBeChecked();
      await expect(saveButton(page)).toBeDisabled();
      await expect(testButton(page)).toBeDisabled();

      await section.getByRole("switch", { name: "Send email" }).check();
      await section.getByLabel("Mail server", { exact: true }).fill("127.0.0.1");
      // The usual port follows the security until another one is typed.
      await section.getByLabel("Security").selectOption("none");
      await expect(section.getByLabel("Port")).toHaveValue("25");
      await section.getByLabel("Port").fill(String(mailServer.port));
      await section.getByLabel("Sender address").fill("diagrams@example.com");
      await section.getByLabel("Sender name").fill("Diagrams");
      await expect(testButton(page)).toBeDisabled();
      await saveButton(page).click();
      await expect(section.getByTestId("email-saved")).toHaveText("Email settings saved.");
      expect(await readEmailSettings(request)).toMatchObject({
        enabled: true,
        problem: null,
        host: "127.0.0.1",
        port: mailServer.port,
        security: "none",
        sender_name: "Diagrams",
      });

      await testButton(page).click();
      await expect(section.getByTestId("email-test-sent")).toHaveText(
        `The mail server took a test email to ${admin.email}.`,
      );
      expect(mailServer.mails).toHaveLength(1);
      expect(mailServer.mails[0]).toContain(`To: ${admin.email}`);
      await expectNoAxeViolationsInBothThemes(page, "the Email section with a sent test");

      await section.getByRole("switch", { name: "Send email" }).uncheck();
      await saveButton(page).click();
      await expect(section.getByTestId("email-saved")).toHaveText("Email settings saved.");
      await expect(testButton(page)).toBeDisabled();
      expect((await readEmailSettings(request)).enabled).toBe(false);
      await page.reload();
      await expect(section.getByRole("switch", { name: "Send email" })).not.toBeChecked();
      await expect(section.getByLabel("Mail server", { exact: true })).toHaveValue("127.0.0.1");
    } finally {
      await mailServer.close();
    }
  });

  test("SV-11.1 a refused value shows under its field, which gets the focus", async ({
    page,
    request,
  }) => {
    await openEmailSection(page, request);
    const section = emailSection(page);
    const host = section.getByLabel("Mail server", { exact: true });
    await host.fill("smtp.example.com:587");
    await saveButton(page).click();
    await expect(section.locator("#email-host-error")).toContainText("without a port");
    await expect(host).toBeFocused();
    await expect(host).toHaveAttribute("aria-invalid", "true");

    await host.fill("smtp.example.com");
    await section.getByLabel("Port").fill("70000");
    await saveButton(page).click();
    await expect(section.locator("#email-port-error")).toHaveText("Enter a port from 1 to 65535.");
    expect((await readEmailSettings(request)).host).toBe("");
    await expectNoAxeViolationsInBothThemes(page, "the Email section with a refused field");
  });

  test("SV-11.2 the saved password is never shown, and another mail server asks for it again", async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    expect((await request.put(emailPath, { data: settingsWithPassword })).status()).toBe(200);
    await signInPage(page, admin);
    await openInstanceSettings(page);
    const section = emailSection(page);
    const password = section.getByLabel("Password");
    await expect(section.getByText("A password is saved.")).toBeVisible();
    await expect(password).toHaveValue("");

    await section.getByLabel("Mail server", { exact: true }).fill("mail.example.com");
    await expect(section.locator("#email-password-hint")).toContainText("Enter the password again");
    await saveButton(page).click();
    await expect(section.locator("#email-password-error")).toBeVisible();
    await expect(password).toBeFocused();
    expect((await readEmailSettings(request)).host).toBe("smtp.example.com");

    await password.fill(mailPassword);
    await saveButton(page).click();
    await expect(section.getByTestId("email-saved")).toHaveText("Email settings saved.");
    await expect(password).toHaveValue("");
    expect(await readEmailSettings(request)).toMatchObject({
      host: "mail.example.com",
      password_set: true,
    });
  });

  test("SV-11.4 a failed test names the step and the mail server's reply", async ({
    page,
    request,
  }) => {
    const mailServer = await startFakeMailServer("550 5.7.1 Not from here");
    try {
      await setUpThroughApi(request);
      const saved = await request.put(emailPath, {
        data: {
          enabled: true,
          host: "127.0.0.1",
          port: mailServer.port,
          security: "none",
          sender_address: "diagrams@example.com",
        },
      });
      expect(saved.status()).toBe(200);
      await signInPage(page, admin);
      await openInstanceSettings(page);
      await testButton(page).click();
      const failure = emailSection(page).getByTestId("form-problem");
      await expect(failure).toContainText("the mail server did not take it");
      await expect(failure).toContainText("Not from here");
      expect(mailServer.mails).toHaveLength(0);
      await expectNoAxeViolationsInBothThemes(page, "the Email section with a failed test");
    } finally {
      await mailServer.close();
    }
  });
});

test.describe("with settings from the environment", () => {
  test.use({
    hasPublicUrl: true,
    serverSettings: {
      DBTABLESKETCH_SMTP_HOST: "smtp.example.com",
      DBTABLESKETCH_SMTP_SENDER_ADDRESS: "diagrams@example.com",
    },
  });

  test("SV-11.3 what the environment sets is shown and cannot be changed", async ({
    page,
    request,
  }) => {
    await openEmailSection(page, request);
    const section = emailSection(page);
    const host = section.getByLabel("Mail server", { exact: true });
    await expect(section.getByRole("switch", { name: "Send email" })).toBeChecked();
    await expect(section.getByRole("switch", { name: "Send email" })).toBeDisabled();
    await expect(host).toHaveValue("smtp.example.com");
    await expect(host).not.toBeEditable();
    await expect(section.locator("#email-host-hint")).toHaveText("Set by the environment.");
    await expect(section.getByLabel("Sender address")).not.toBeEditable();

    // The others are saved without the fields the server would refuse.
    await section.getByLabel("Sender name").fill("Diagrams");
    await saveButton(page).click();
    await expect(section.getByTestId("email-saved")).toHaveText("Email settings saved.");
    expect((await readEmailSettings(request)).sender_name).toBe("Diagrams");
  });
});

test("SV-11.1 without a public URL email cannot be turned on, and the page names the setting", async ({
  page,
  request,
}) => {
  await openEmailSection(page, request);
  const section = emailSection(page);
  await expect(section.getByRole("switch", { name: "Send email" })).toBeDisabled();
  await expect(section.getByText("DBTABLESKETCH_PUBLIC_URL")).toBeVisible();
  // The rest can be filled in before.
  await section.getByLabel("Mail server", { exact: true }).fill("smtp.example.com");
  await saveButton(page).click();
  await expect(section.getByTestId("email-saved")).toHaveText("Email settings saved.");
});

test("SV-11.1 a member never sees the Email section", async ({ page, request, server }) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  await page.goto("/settings/instance");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("region", { name: "Profile" })).toBeVisible();
  await expect(emailSection(page)).toHaveCount(0);
});
