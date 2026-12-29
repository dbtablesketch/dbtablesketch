// `suggest_changes` on the server build (MC-08.3, MC-08.4), against the real binary: only who may edit
// gets it, it follows a level that changes while the diagram is open, and nothing reaches the server
// before the person applies.
import {
  browserWithTools,
  callTool,
  expectNoTool,
  expectTool,
  giveTestTool,
  listedToolNames,
  readingToolNames,
  testToolName,
} from "../e2e/agent-tools-pages";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  reviewRefusal,
} from "../e2e/change-review-pages";
import { grantLevel, shareShopWithMember } from "./access-steps";
import { openOnlineShop, storedDiagram, storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

const toolName = "suggest_changes";
const suggestion = {
  title: "Drop coupons",
  patch: { ops: [{ op: "table.delete", id: "coupons" }] },
};

for (const level of ["view", "comment"] as const) {
  test(`MC-08.4 with ${level} it is not offered, and it comes and goes with edit`, async ({
    page,
    request: teamOwner,
  }) => {
    await giveTestTool(page);
    const memberId = await shareShopWithMember(page, teamOwner, level);
    await openOnlineShop(page);
    await expectTool(page, testToolName);
    expect(await listedToolNames(page)).toEqual([...readingToolNames, testToolName]);

    await grantLevel(teamOwner, memberId, "edit");
    await expectTool(page, toolName);
    await grantLevel(teamOwner, memberId, level);
    await expectNoTool(page, toolName);
  });
}

test("MC-08.3 nothing is stored before the person applies the changes", async ({
  page,
  request: teamOwner,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  await expectTool(page, toolName);
  const storedTableIds = async () =>
    (await storedDocument(page)).document.schema.tables.map(({ id }) => id);

  expect(await callTool(page, toolName, suggestion)).toContain("The person decides");
  await expectReview(page, "Drop coupons");
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  expect((await storedDiagram(page)).revision).toBe(1);

  await callTool(page, toolName, suggestion);
  await expectReview(page, "Drop coupons");
  expect(await storedTableIds()).toContain("coupons");
  await applyChanges(page).click();
  await expect.poll(storedTableIds).not.toContain("coupons");
});

test("MC-08.4 a level that is lowered while the review is open takes the tool and Apply away", async ({
  page,
  request: teamOwner,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const memberId = await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  await expectTool(page, toolName);
  await callTool(page, toolName, suggestion);
  await expectReview(page, "Drop coupons");
  await grantLevel(teamOwner, memberId, "view");
  await expectNoTool(page, toolName);
  await expect(reviewRefusal(page)).toContainText("You can no longer edit this diagram.");
  await expect(applyChanges(page)).toBeDisabled();
  await grantLevel(teamOwner, memberId, "edit");
  await expectTool(page, toolName);
  await expect(applyChanges(page)).toBeEnabled();
});
