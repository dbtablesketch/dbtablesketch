// The address of a proposal (PR-02.3) against the real binary: signed in, after signing in first, and of
// one that is not there. The page is a member of the shop's team; `request` is the team's owner.
import type { Page } from "@playwright/test";

import { newObjectId } from "../../src/lib/core/object-ids";
import { header } from "../e2e/canvas-behavior-pages";
import { applyChanges, changeReview, closeReview, expectReview } from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { member } from "./account-steps";
import { onlineShopId, onlineShopText, openOnlineShop, storedDiagram } from "./diagram-steps";
import {
  makeProposingToken,
  proposalButton,
  proposalHead,
  proposalRow,
  proposalRows,
  proposalsAddress,
  proposalsPanel,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const diagramPath = `/d/${onlineShopId}`;
const proposalPath = (proposalId: string) => `${diagramPath}?proposal=${proposalId}`;
const goneSentence = "This proposal does not exist anymore.";

/** Opens an address of the shop, and waits for the app as `openOnlineShop` does on a shared Mac. */
async function openShopAt(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await expect(page.getByTestId("editor-title")).toBeAttached({ timeout: 15_000 });
}

test("PR-02.3 PR-07.3 the link opens the review and applies nothing, and a reload the diagram alone", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  const proposalId = await sendProposal(server.origin, token, "Add the day of birth");
  await openShopAt(page, proposalPath(proposalId));
  await expectReview(page, "Add the day of birth");
  await expect(applyChanges(page)).toBeEnabled();
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  expect((await storedDiagram(page)).revision).toBe(1);
  await expect(proposalHead(page)).toContainText("Add the day of birth");
  await expect(proposalHead(page)).toContainText("Open");
  await expect(header(page, "orders")).toBeAttached();
  await expect(proposalButton(page, "Back")).toBeFocused();
  await expect(page).toHaveURL(`${server.origin}${diagramPath}`);

  await proposalButton(page, "Back").click();
  await expect(proposalRows(page)).toHaveCount(1);
  await openOnlineShop(page);
  await expect(proposalHead(page)).toHaveCount(0);
});

test("PR-02.3 the link opens the review also after signing in first", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "view");
  const token = await makeProposingToken(request);
  const proposalId = await sendProposal(server.origin, token, "Add the day of birth");
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);

  await page.goto(proposalPath(proposalId));
  await expect(page).toHaveURL(
    `${server.origin}/login?next=${encodeURIComponent(proposalPath(proposalId))}`,
  );
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.keyboard.press("Enter");
  await expectReview(page, "Add the day of birth");
  await expect(applyChanges(page)).toHaveCount(0);
  await expect(page).toHaveURL(`${server.origin}${diagramPath}`);
});

for (const kind of ["deleted", "unknown", "malformed"] as const) {
  test(`PR-02.3 the link to a proposal with ${kind === "malformed" ? "an id that is none" : `a ${kind} id`} opens the diagram and says so`, async ({
    page,
    request,
    server,
  }) => {
    await shareShopWithMember(page, request, "edit");
    const token = await makeProposingToken(request);
    await sendProposal(server.origin, token, "Still here");
    let proposalId = kind === "malformed" ? "../../../auth/session" : newObjectId();
    if (kind === "deleted") {
      proposalId = await sendProposal(server.origin, token, "Soon gone");
      expect((await request.delete(`${proposalsAddress}/${proposalId}`)).ok()).toBe(true);
    }
    const proposalRequests: string[] = [];
    page.on("request", (sent) => {
      const { pathname } = new URL(sent.url());
      if (pathname.startsWith(`${proposalsAddress}/`)) {
        proposalRequests.push(pathname);
      }
    });

    await openShopAt(page, proposalPath(encodeURIComponent(proposalId)));
    await expect(proposalsPanel(page)).toContainText(goneSentence);
    await expect(header(page, "orders")).toBeAttached();
    await expect(proposalHead(page)).toHaveCount(0);
    await expect(changeReview(page)).toHaveCount(0);
    if (kind === "malformed") {
      expect(proposalRequests).toEqual([]);
    }
    await proposalButton(page, "Back").click();
    await expect(proposalRow(page, "Still here")).toBeVisible();
    await expect(proposalRows(page)).toHaveCount(1);
  });
}

test("PR-02.3 the address of another diagram's proposal says that it does not exist", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  const proposalId = await sendProposal(server.origin, token, "Add the day of birth");
  const copyId = newObjectId();
  const created = await page.request.post("/api/diagrams", {
    data: onlineShopText.replace(onlineShopId, copyId),
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await page.goto(`/d/${copyId}?proposal=${proposalId}`);
  await expect(proposalsPanel(page)).toContainText(goneSentence);
});
