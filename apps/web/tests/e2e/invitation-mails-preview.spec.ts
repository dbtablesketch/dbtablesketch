// What the lists and dialogs say about the mail of an invitation (TM-09) in the design preview. The
// server build runs the same steps against a mail server in tests/server/invitation-mails.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  expectNoSidewaysScroll,
  invitationLinkDialog,
  invitationMenuButton,
  invitationRow,
  mailStatus,
  sendAgainByKeyboard,
  sendAgainDialog,
  takeInvitationAction,
} from "./invitation-mails-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

/** The two places with a page of their own; Manage access of the preview has a server without email. */
const places = [
  { name: "team", address: "teams/owner-email", queued: "fred@example.com" },
  { name: "instance", address: "users/email", queued: "gina@example.com" },
] as const;

/** For whoever looks at them: CI keeps the pictures for a day (ci.yml, e2e). */
async function takePictures(page: Page, name: string): Promise<void> {
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.screenshot({
        path: `test-results/pictures/invitation-mails-${name}-${width}-${colorScheme}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  }
}

for (const { name, address, queued } of places) {
  test(`TM-09.4 the invitations of the ${name} say how their mail stands, on a phone too`, async ({
    page,
  }) => {
    await page.goto(`${basePath}/design-preview/${address}`);
    await expect(mailStatus(page, queued)).toHaveText(/Waiting$/);
    await expect(mailStatus(page, "emil.with.a.long.address@accounts.example.com")).toHaveText(
      /Sent$/,
    );
    await expect(page.locator('[data-email-status="not_sent"]')).toHaveText(/Not sent$/);
    // Made before there was a status.
    const oldEmail = name === "team" ? "dan@example.com" : "dora@example.com";
    await expect(invitationRow(page, oldEmail)).toBeVisible();
    await expect(mailStatus(page, oldEmail)).toHaveCount(0);

    await takePictures(page, name);
    await page.setViewportSize({ width: 360, height: 700 });
    await expectNoSidewaysScroll(page);
    await expectNoAxeViolationsInBothThemes(page, `the invitations of the ${name}`);

    await takeInvitationAction(page, queued, "Send again");
    await expect(sendAgainDialog(page)).toBeVisible();
    await expectNoAxeViolationsInBothThemes(page, "the question before sending again");
    await page.keyboard.press("Escape");
    await expect(sendAgainDialog(page)).toHaveCount(0);
    await expect(invitationMenuButton(page, queued)).toBeFocused();
    await sendAgainByKeyboard(page, queued);
    await expect(mailStatus(page, queued)).toHaveText(/Waiting$/);
  });
}

test("TM-09.1 the dialog says whether a mail takes the link there or the person has to", async ({
  page,
}) => {
  await page.goto(`${basePath}/design-preview/users/email-invite`);
  await expect(page.getByRole("dialog")).toContainText("The invitation goes out by email");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Send invitation" }),
  ).toBeVisible();

  await page.goto(`${basePath}/design-preview/users/email-queued`);
  await expect(invitationLinkDialog(page)).toContainText("We are sending it to fred@example.com.");
  await expect(invitationLinkDialog(page).getByRole("button", { name: "Copy link" })).toBeVisible();
  await takePictures(page, "dialog-queued");

  await page.goto(`${basePath}/design-preview/users/email-not-sent`);
  await expect(invitationLinkDialog(page)).toContainText(
    "No email went out, so give this link to fred@example.com yourself.",
  );
  await expectNoAxeViolationsInBothThemes(page, "the link of an invitation without a mail");
});
