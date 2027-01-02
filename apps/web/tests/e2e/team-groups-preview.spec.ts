// The page of a team's groups in the design preview (TM-05.6). The server build runs the same page
// against the real server in tests/server/team-groups.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import {
  chooseDefaultLevel,
  deleteGroupButton,
  expectNoSidewaysScrolling,
  groupMembers,
  groupRow,
  groupsNotice,
  makeGroupByKeyboard,
  newGroupButton,
  toggleMembersByKeyboard,
} from "./team-groups-pages";

const previewAddress = `${basePath}/design-preview/teams`;

for (const state of ["groups", "groups-member"]) {
  test(`TM-05.6 the preview's ${state} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${state}`);
    await expect(groupMembers(page, "Backend")).toHaveText(["Bea Member", "Cleo Example"]);
    await expect(newGroupButton(page)).toHaveCount(state === "groups" ? 1 : 0);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the preview's ${state}`);
  });
}

test("TM-05.6 the preview's groups are made, changed and deleted with the keyboard alone", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/owner`);
  await page.getByRole("link", { name: "See the groups" }).press("Enter");
  await makeGroupByKeyboard(page, "Support");
  await toggleMembersByKeyboard(page, "Support", ["Ada Admin", "Bea Member"]);
  await expect(groupMembers(page, "Support")).toHaveText(["Ada Admin", "Bea Member"]);
  await chooseDefaultLevel(page, "Everyone", "Can edit", "None");

  await deleteGroupButton(page, "Backend").press("Enter");
  const question = page.getByRole("dialog", { name: "Delete Backend?" });
  await expect(question).toContainText("12 diagrams are shared with this group.");
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(deleteGroupButton(page, "Backend")).toBeFocused();
  await deleteGroupButton(page, "Backend").press("Enter");
  await question.getByRole("button", { name: "Delete" }).press("Enter");
  await expect(groupRow(page, "Backend")).toHaveCount(0);
  await expect(groupsNotice(page)).toHaveText("The group Backend was deleted.");
  await expect(page.getByRole("heading", { name: "Groups", level: 2 })).toBeFocused();
});

test("TM-05.6 the preview's dialogs fit a phone, and axe finds nothing on them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${previewAddress}/groups`);
  for (const [buttonName, dialogName] of [
    ["New group", "New group"],
    ["Rename Backend", "Rename Backend"],
    ["Change the members of Backend", "Members of Backend"],
    ["Delete Backend", "Delete Backend?"],
  ] as const) {
    await page.getByRole("button", { name: buttonName }).click();
    await expect(page.getByRole("dialog", { name: dialogName })).toBeVisible();
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the dialog ${dialogName}`);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});
