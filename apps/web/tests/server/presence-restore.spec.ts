// Restore while others have the diagram open, against the real binary (RT-07.6, RT-05.5).
import type { Page } from "@playwright/test";

import { card, clickHeader, tableCount } from "../e2e/canvas-behavior-pages";
import {
  askToRestoreVersion,
  confirmRestore,
  openHistoryTab,
  restoreQuestion,
  tagCurrentFirst,
  tagVersion,
  versionNames,
} from "../e2e/version-pages";
import { shareShopWithMember } from "./access-steps";
import { admin, member } from "./account-steps";
import { onlineShopId, openOnlineShop } from "./diagram-steps";
import { openShopForAdmin } from "./live-steps";
import { openForMemberAndAdmin, wideScreen } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: wideScreen });

const versionName = "Before launch";
const taggedName = `Before restoring ${versionName}`;
const memberIsEditing = `${member.name} is editing this diagram.`;
const notices = (page: Page) => page.locator("[data-sonner-toast]");

async function deleteTable(page: Page, tableId: string): Promise<void> {
  await clickHeader(page, tableId);
  await page.keyboard.press("Delete");
  await expect(card(page, tableId)).toHaveCount(0);
}

/** The ids of the tables in the version with this name, as the server has it. */
async function tablesOfVersion(page: Page, name: string): Promise<string[]> {
  const address = `/api/diagrams/${onlineShopId}/versions`;
  const versions = (await (await page.request.get(address)).json()) as {
    version_id: string;
    name: string;
  }[];
  const version = versions.find((one) => one.name === name);
  const answer = await page.request.get(`${address}/${version?.version_id}`);
  expect(answer.status()).toBe(200);
  const { document } = (await answer.json()) as {
    document: { schema: { tables: { id: string }[] } };
  };
  return document.schema.tables.map(({ id }) => id);
}

test("RT-07.6 RT-05.5 a restore says who is editing, keeps their last change in a version, and is told to them", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await tagVersion(adminPage, versionName);
  await openHistoryTab(adminPage);
  await askToRestoreVersion(adminPage, versionName);
  const question = restoreQuestion(adminPage, versionName);
  await expect(question).toContainText(memberIsEditing);
  await expect(tagCurrentFirst(adminPage)).toBeDisabled();
  await expect(tagCurrentFirst(adminPage)).toHaveAccessibleDescription(/always tagged/);

  // Confirmed a moment before, so the server may not have written it yet.
  await deleteTable(page, "categories");
  await expect(tableCount(adminPage)).toContainText(/(^|\D)16 tables/);
  await confirmRestore(adminPage, versionName).click();
  await expect(question).toHaveCount(0);
  await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
  await expect(
    notices(page).filter({ hasText: `${admin.name} restored the version ${versionName}.` }),
  ).toBeVisible();
  // One sentence for the whole change, and none about single objects.
  await expect(notices(page).filter({ hasText: /replaced the whole|deleted/ })).toHaveCount(0);
  await expect(versionNames(adminPage)).toHaveText([taggedName, versionName]);
  const taggedTables = await tablesOfVersion(adminPage, taggedName);
  expect(taggedTables).toHaveLength(16);
  expect(taggedTables).not.toContain("categories");

  // Bea builds on it, so it cannot be undone any more.
  await deleteTable(page, "categories");
  await expect(tableCount(adminPage)).toContainText(/(^|\D)16 tables/);
  await adminPage.keyboard.press("ControlOrMeta+z");
  await expect(
    notices(adminPage).filter({
      hasText: `Cannot undo the restore: ${member.name} has changed the diagram since. The diagram before it is the version "${taggedName}".`,
    }),
  ).toBeVisible();
  await expect(tableCount(adminPage)).toContainText(/(^|\D)16 tables/);
  await adminPage.context().close();
});

test("RT-07.6 somebody who may only view is not named, and the box can be turned off", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server }, "view");
  await expect(adminPage.getByRole("group", { name: "People here" })).toBeVisible();
  await tagVersion(adminPage, versionName);
  await openHistoryTab(adminPage);
  await askToRestoreVersion(adminPage, versionName);
  await expect(restoreQuestion(adminPage, versionName)).not.toContainText("editing this diagram");
  await tagCurrentFirst(adminPage).uncheck();
  await confirmRestore(adminPage, versionName).click();
  await expect(restoreQuestion(adminPage, versionName)).toHaveCount(0);
  await expect(versionNames(adminPage)).toHaveText([versionName]);
  await adminPage.context().close();
});

test("RT-07.6 somebody who comes while the question is open changes it, and so does leaving", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const adminPage = await openShopForAdmin(browser, server.origin);
  await tagVersion(adminPage, versionName);
  await openHistoryTab(adminPage);
  await askToRestoreVersion(adminPage, versionName);
  await tagCurrentFirst(adminPage).uncheck();

  await openOnlineShop(page);
  await expect(restoreQuestion(adminPage, versionName)).toContainText(memberIsEditing);
  await expect(tagCurrentFirst(adminPage)).toBeChecked();
  await expect(tagCurrentFirst(adminPage)).toBeDisabled();

  await page.close();
  await expect(restoreQuestion(adminPage, versionName)).not.toContainText("editing this diagram");
  // The person's own choice is there again.
  await expect(tagCurrentFirst(adminPage)).not.toBeChecked();
  await expect(tagCurrentFirst(adminPage)).toBeEnabled();
  await adminPage.context().close();
});
