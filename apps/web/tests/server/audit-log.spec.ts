// The audit logs' pages of the server build against the real binary (SV-12.7): /settings/audit and
// /settings/teams/<team id>/audit. What is written and who may read it have their Rust tests.
import { readFile } from "node:fs/promises";

import type { APIRequestContext } from "@playwright/test";

import {
  auditCount,
  auditEvents,
  choosePersonByKeyboard,
  kindChoice,
  personSearch,
  readThreePagesByKeyboard,
} from "../e2e/audit-log-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { expectNoSidewaysScrolling } from "../e2e/team-groups-pages";
import { admin, member, openInstanceSettings, setUpThroughApi, signInPage } from "./account-steps";
import { expect, test } from "./server-fixture";
import { teamName } from "./team-invitation-steps";
import { cleo, createTeam, makeTeamOfThree } from "./team-steps";

/** Renames the team so often that its log has this many events more; it ends as `Shop <count>`. */
async function renameTeam(request: APIRequestContext, teamId: string, count: number) {
  for (let number = 1; number <= count; number += 1) {
    const renamed = await request.patch(`/api/teams/${teamId}`, {
      data: { name: `Shop ${number}` },
    });
    expect(renamed.status()).toBe(200);
  }
}

test("SV-12.7 an admin reads the team's 120 events in three pages with the keyboard alone", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  const teamId = await createTeam(request, teamName);
  await renameTeam(request, teamId, 120);
  await signInPage(page, admin);
  await page.goto(`/settings/teams/${teamId}`);
  await page.getByRole("link", { name: "See the audit log" }).press("Enter");
  await expect(page).toHaveURL(`${server.origin}/settings/teams/${teamId}/audit`);
  await expect(auditEvents(page).first()).toContainText(
    "Ada Admin renamed the team from Shop 119 to Shop 120",
  );
  await readThreePagesByKeyboard(page);
  await expect(auditEvents(page).last()).toContainText(`from ${teamName} to Shop 1`);
});

test("SV-12.7 the filters by person and kind hold after a reload, and the export has them", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await page.goto(`/settings/teams/${teamId}/audit`);
  // Two invitations, each made and accepted.
  await expect(auditEvents(page)).toHaveCount(4);
  await expect(page.getByTestId("audit-log")).not.toContainText("127.0.0.1");
  await choosePersonByKeyboard(page, "bea", member.name);
  await expect(auditEvents(page)).toHaveText([/Bea Member joined the team as member/]);
  await kindChoice(page).selectOption({ label: "Member joined" });
  await expect(page).toHaveURL(/kind=member_joined/);
  await page.reload();
  await expect(kindChoice(page)).toHaveValue("member_joined");
  await expect(auditEvents(page)).toHaveCount(1);

  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export as CSV" }).press("Enter");
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^audit-log-\d{4}-\d\d-\d\d\.csv$/);
  const lines = (await readFile(await download.path(), "utf8")).trimEnd().split("\r\n");
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain("member_joined");

  await page.getByRole("button", { name: `Remove the filter by ${member.name}` }).press("Enter");
  await expect(personSearch(page)).toBeFocused();
  await expect(auditEvents(page)).toHaveCount(2);
});

test.describe("where the day starts 14 hours before UTC", () => {
  test.use({ timezoneId: "Pacific/Kiritimati" });

  test("SV-12.7 the days filtered by are those of the reader", async ({ page, request }) => {
    await setUpThroughApi(request);
    await signInPage(page, admin);
    await page.goto("/settings/audit");
    await expect(auditEvents(page)).toHaveCount(2);
    const asked = page.waitForRequest((sent) => sent.url().includes("/api/instance/audit?"));
    await page.getByLabel("From", { exact: true }).fill("2026-12-10");
    const askedAddress = new URL((await asked).url());
    expect(askedAddress.searchParams.get("from")).toBe("2026-12-09T10:00:00.000Z");
    await page.getByLabel("Until", { exact: true }).fill("2026-12-11");
    await expect(page).toHaveURL(/from=2026-12-10&until=2026-12-11/);
    await page.getByLabel("From", { exact: true }).fill("");
    await page.getByLabel("Until", { exact: true }).fill("2020-01-01");
    await expect(auditCount(page)).toHaveText("No event matches these filters.");
    await expect(auditEvents(page)).toHaveCount(0);
  });
});

test("SV-12.7 the instance's admin finds the log in the settings, and axe finds nothing", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/account");
  await page.getByRole("link", { name: "Audit log" }).click();
  await expect(page).toHaveURL(`${server.origin}/settings/audit`);
  await expect(auditEvents(page)).toHaveText([
    /Ada Admin signed in with their password\s*from 127\.0\.0\.1/,
    /Ada Admin set the server up and created its first account/,
  ]);
  await expectNoAxeViolationsInBothThemes(page, "/settings/audit");
  await page.setViewportSize({ width: 360, height: 700 });
  await expectNoSidewaysScrolling(page);
});

test("SV-12.5 a member is told no, and whoever is outside the team or no admin sees no log", async ({
  page,
  request,
  server,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  const otherTeamId = await createTeam(request, "Another team");
  await expectTeamLog(cleo, true);
  await expectTeamLog(member, false);

  await page.goto(`/settings/teams/${otherTeamId}/audit`);
  await expect(page.getByTestId("audit-log")).toContainText(
    "You are in no team with this address.",
  );
  await page.goto("/settings/audit");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("link", { name: "Audit log" })).toHaveCount(0);

  async function expectTeamLog(person: { email: string; password: string }, isReader: boolean) {
    await signInPage(page, person);
    await page.goto(`/settings/teams/${teamId}`);
    await expect(page.getByRole("link", { name: "See the groups" })).toBeVisible();
    await expect(page.getByRole("link", { name: "See the audit log" })).toHaveCount(
      isReader ? 1 : 0,
    );
    await page.goto(`/settings/teams/${teamId}/audit`);
    if (isReader) {
      await expect(auditEvents(page)).toHaveCount(4);
      return;
    }
    await expect(page.getByText("Your role in this team does not allow this.")).toBeVisible();
    await expect(auditEvents(page)).toHaveCount(0);
  }
});

test("SV-12.6 the admin sets how long the log is kept, and a wrong number is said at its field", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openInstanceSettings(page);
  const daysField = page.getByLabel("Keep log for days");
  const saveButton = page.getByRole("button", { name: "Save", exact: true });
  await expect(daysField).toHaveValue("365");
  for (const wrongDays of ["29", "", "a year"]) {
    await daysField.fill(wrongDays);
    await saveButton.click();
    await expect(page.locator('[data-field-error="audit_days"]')).toHaveText(
      "Give a whole number of days from 30 to 3650.",
    );
  }
  await daysField.fill("90");
  await saveButton.click();
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");
  await page.reload();
  await expect(daysField).toHaveValue("90");
});
