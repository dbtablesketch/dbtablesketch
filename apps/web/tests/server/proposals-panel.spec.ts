// The Proposals tab in the editor (PR-02.1, PR-02.2, PR-02.5) against the real binary: a program sends
// proposals with a token, and two people have the diagram open. The page is a member of the shop's team;
// `request` is the team's owner, for whom the program acts.
import type { APIRequestContext, Page } from "@playwright/test";

import { signedOutBanner, signedOutSentences } from "../e2e/access-ended-pages";
import { paletteOptions } from "../e2e/switch-diagram-pages";
import { removeLevel, shareShopWithMember } from "./access-steps";
import { admin, signInPage } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import { expectNoAxeViolationsInPanel, rightPanel } from "./discussion-steps";
import { followLiveConnection, openShopForAdmin, refuseLiveConnections } from "./live-steps";
import {
  expectOpenCount,
  makeProposingToken,
  openProposal,
  openProposalsTab,
  proposalButton,
  proposalHead,
  proposalListTab,
  proposalRow,
  proposalRows,
  proposalsAddress,
  proposalsPanel,
  proposalsTab,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

async function decide(
  request: APIRequestContext,
  proposalId: string,
  decision: "decline" | "reopen",
): Promise<void> {
  const decided = await request.post(`${proposalsAddress}/${proposalId}/${decision}`, {
    data: decision === "decline" ? { reason: null } : undefined,
  });
  expect(decided.status()).toBe(200);
}

/** The titles the list shows, in its order. */
const expectTitles = (page: Page, titles: string[]) =>
  expect(proposalRows(page)).toContainText(titles);

test("PR-02.1 the list has the open and the closed ones, the newest first, with who sent them", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await openOnlineShop(page);
  await expectOpenCount(page, 0);
  await openProposalsTab(page);
  await expect(proposalsPanel(page)).toContainText("No proposals yet.");

  await sendProposal(server.origin, token, "Add the day of birth");
  const declinedId = await sendProposal(server.origin, token, "Add it once more");
  await sendProposal(server.origin, token, "Add it a third time");
  await expectTitles(page, ["Add it a third time", "Add it once more", "Add the day of birth"]);
  const row = proposalRow(page, "Add the day of birth");
  await expect(row).toContainText(`${admin.name}, through the API`);
  await expect(row).toContainText(/\d+ days left/);

  await decide(request, declinedId, "decline");
  await expectTitles(page, ["Add it a third time", "Add the day of birth"]);
  await proposalListTab(page, "Closed").click();
  await expectTitles(page, ["Add it once more"]);
  await expect(proposalRow(page, "Add it once more")).toContainText("Declined");
  await expectNoAxeViolationsInPanel(page, "the closed proposals");
});

test("PR-02.1 a longer list comes 50 at a time", async ({ page, request, server }) => {
  await shareShopWithMember(page, request, "view");
  const token = await makeProposingToken(request);
  for (let number = 1; number <= 52; number += 1) {
    await sendProposal(server.origin, token, `Change number ${number}.`);
  }
  await openOnlineShop(page);
  await expectOpenCount(page, 52);
  await openProposalsTab(page);
  await expect(proposalRows(page)).toHaveCount(50);
  await expect(proposalRows(page).first()).toContainText("Change number 52.");
  await proposalButton(page, "Show more").click();
  await expect(proposalRows(page)).toHaveCount(52);
  await expect(proposalButton(page, "Show more")).toHaveCount(0);
});

test("PR-02.2 what is sent, declined, reopened and deleted shows for two people without a reload", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  // One looks at the list, the other only at the number.
  await openOnlineShop(page);
  await openProposalsTab(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  const expectForBoth = async (count: number) => {
    await expectOpenCount(page, count);
    await expectOpenCount(adminPage, count);
    await expect(proposalRows(page)).toHaveCount(count);
  };
  await expectForBoth(0);

  const firstId = await sendProposal(server.origin, token, "Add the day of birth");
  await expectForBoth(1);
  const secondId = await sendProposal(server.origin, token, "Add it once more");
  await expectForBoth(2);
  await decide(request, firstId, "decline");
  await expectForBoth(1);
  await decide(request, firstId, "reopen");
  await expectForBoth(2);
  expect((await request.delete(`${proposalsAddress}/${secondId}`)).ok()).toBe(true);
  await expectForBoth(1);

  // A decision in one browser is seen in the other, also in the proposal that is open there.
  await openProposalsTab(adminPage);
  await openProposal(adminPage, "Add the day of birth");
  await openProposal(page, "Add the day of birth");
  await proposalButton(page, "Decline").click();
  await page.getByRole("dialog").getByLabel("Reason").fill("Not now.");
  await page.getByRole("dialog").getByRole("button", { name: "Decline", exact: true }).click();
  await expect(proposalHead(adminPage)).toContainText("Not now.");
  await expectOpenCount(page, 0);
  await expectOpenCount(adminPage, 0);
  await adminPage.context().close();
});

test("PR-02.2 a connection that was lost reads them again on return", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openProposalsTab(page);
  await expect(proposalsPanel(page)).toContainText("No proposals yet.");
  connection.loseNetwork();
  await sendProposal(server.origin, token, "Add the day of birth");
  // Nothing told the page, and its next look is seconds away.
  await expectOpenCount(page, 0);
  await connection.comeOnline();
  await expect(proposalRow(page, "Add the day of birth")).toBeVisible();
  await expectOpenCount(page, 1);
});

test("PR-02.2 without a live connection they are read when the page shows again", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await refuseLiveConnections(page);
  await openOnlineShop(page);
  await expectOpenCount(page, 0);
  await sendProposal(server.origin, token, "Add the day of birth");
  await setPageVisibility(page, "visible");
  await expectOpenCount(page, 1);
});

test("PR-02.2 whoever loses the diagram is told no number any more, and the panel says so", async ({
  page,
  request,
  server,
}) => {
  const memberId = await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  const proposalId = await sendProposal(server.origin, token, "Add the day of birth");
  await openOnlineShop(page);
  await openProposalsTab(page);
  await expectOpenCount(page, 1);
  await openProposal(page, "Add the day of birth");
  await expect(proposalButton(page, "Decline")).toBeVisible();

  await removeLevel(request, memberId);
  await expect(proposalsPanel(page)).toContainText(
    "The proposals of this diagram can no longer be reached.",
  );
  await expectOpenCount(page, 0);
  await expect(proposalButton(page, "Decline")).toHaveCount(0);
  const answer = await page.request.get(`${proposalsAddress}/${proposalId}`);
  expect(answer.status()).toBe(404);
});

test("PR-02.2 another account that signs in decides nothing in the panel of the first", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Add the day of birth");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openProposalsTab(page);
  await openProposal(page, "Add the day of birth");

  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
  await expect(signedOutBanner(page)).toContainText(signedOutSentences.signedOut);
  await signInPage(page, admin);
  await setPageVisibility(page, "visible");
  await expect(signedOutBanner(page)).toContainText(signedOutSentences.otherAccount);
  await expect(proposalsPanel(page)).toContainText("Reload to decide here.");
  await expect(proposalButton(page, "Decline")).toHaveCount(0);
  await expectOpenCount(page, 0);
});

test("PR-02.5 View > Proposals and the palette open and close the panel, whose code comes with it", async ({
  page,
  request,
}) => {
  const scripts: Promise<string>[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".js")) {
      scripts.push(response.text().catch(() => ""));
    }
  });
  const hasPanel = async () =>
    (await Promise.all(scripts)).some((script) => script.includes("data-proposals-panel"));

  await shareShopWithMember(page, request, "view");
  await openOnlineShop(page);
  await expect(proposalsTab(page)).toHaveAttribute("aria-selected", "false");
  expect(await hasPanel()).toBe(false);

  const viewItem = page.getByRole("menuitemcheckbox", { name: "Proposals" });
  const openViewMenu = () =>
    page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "View" }).click();
  await openViewMenu();
  await expect(viewItem).not.toBeChecked();
  await viewItem.click();
  await expect(proposalsPanel(page)).toContainText("No proposals yet.");
  expect(await hasPanel()).toBe(true);
  await openViewMenu();
  await expect(viewItem).toBeChecked();
  await viewItem.click();
  await expect(rightPanel(page)).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("combobox").fill("proposals");
  // The pages of the docs that the palette finds too come a moment later, or sooner.
  await paletteOptions(page).filter({ hasText: "Proposals" }).click();
  await expect(proposalsPanel(page)).toBeVisible();
});

test("PR-02.1 a list that cannot be read again stays, and says so", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Add the day of birth");
  await openOnlineShop(page);
  await openProposalsTab(page);
  await expect(proposalRows(page)).toHaveCount(1);
  const listRequests = (address: URL) => address.pathname === proposalsAddress;
  await page.route(listRequests, (route) => route.abort());
  await sendProposal(server.origin, token, "Add it once more");
  await expect(proposalsPanel(page)).toContainText("This list may not be up to date.");
  await expect(proposalRows(page)).toHaveCount(1);
  await page.unroute(listRequests);
  await proposalButton(page, "Try again").click();
  await expect(proposalRows(page)).toHaveCount(2);
  await expect(proposalsPanel(page)).not.toContainText("This list may not be up to date.");
  await expect(proposalListTab(page, "Open")).toBeFocused();
});
