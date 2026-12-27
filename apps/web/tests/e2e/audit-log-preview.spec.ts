// The audit logs in the design preview (SV-12.7). The server build runs the same pages against the real
// server in tests/server/audit-log.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  auditCount,
  auditEvents,
  choosePersonByKeyboard,
  kindChoice,
  personSearch,
  readThreePagesByKeyboard,
} from "./audit-log-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { expectNoSidewaysScrolling } from "./team-groups-pages";

const previewAddress = `${basePath}/design-preview/audit`;

/** Each state's address and a text only it has. */
const states = [
  { address: "instance", text: "Bea Member signed in with their password" },
  { address: "team", text: "Ada Admin changed Cleo Example's role from member to admin" },
  { address: "empty", text: "Nothing has happened yet that this log is about." },
  { address: "team?until=2020-01-01", text: "No event matches these filters." },
  { address: "failed", text: "Something went wrong on the server." },
];

for (const { address, text } of states) {
  test(`SV-12.7 the preview's audit log ${address} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${address}`);
    await expect(page.getByRole("main")).toContainText(text);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the audit log ${address}`);
  });
}

for (const state of ["instance", "team"]) {
  test(`SV-12.7 the preview's 120 events of ${state} are read in three pages by keyboard`, async ({
    page,
  }) => {
    await page.goto(`${previewAddress}/${state}`);
    await readThreePagesByKeyboard(page);
  });
}

test("SV-12.7 the preview's filters stay in the address, and Clear filters takes them away", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/team`);
  await choosePersonByKeyboard(page, "cleo", "Cleo Example");
  await expect(page).toHaveURL(/\?person=/);
  await kindChoice(page).selectOption({ label: "Group deleted" });
  await expect(page).toHaveURL(/kind=group_deleted/);
  await expect(auditEvents(page).first()).toContainText("Cleo Example deleted the group Design");
  const shownCount = await auditEvents(page).count();

  await page.reload();
  await expect(
    page.getByRole("button", { name: "Remove the filter by Cleo Example" }),
  ).toBeVisible();
  await expect(kindChoice(page)).toHaveValue("group_deleted");
  await expect(auditEvents(page)).toHaveCount(shownCount);

  await page.getByRole("button", { name: "Clear filters" }).press("Enter");
  await expect(page).toHaveURL(`${previewAddress}/team`);
  await expect(auditCount(page)).toHaveText("The newest 50 events are shown.");
  await expect(personSearch(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Audit log", level: 2 })).toBeFocused();
});
