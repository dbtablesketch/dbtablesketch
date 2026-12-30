// Applying a proposal from its review (PR-04.3, PR-04.4, PR-05.4, PR-07.3) against the real binary, with
// two people in the diagram: the page is a member of the shop's team, and `request` is the team's owner,
// for whom the program acts and who has a browser of their own.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { APIRequestContext, Browser, Locator, Page } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import {
  applyChanges,
  changeReview,
  expectReview,
  handOverChanges,
  reviewNotice,
  reviewRefusal,
  reviewRow,
} from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { admin, member } from "./account-steps";
import { onlineShopId, openOnlineShop, storedDiagram, storedDocument } from "./diagram-steps";
import { followLiveConnection, openFollowedShopForAdmin, openShopForAdmin } from "./live-steps";
import {
  expectOpenCount,
  makeProposingToken,
  openProposal,
  openProposalsTab,
  proposalHead,
  proposalsAddress,
  reviewOpenedProposal,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const title = "Add wishlists";
const versionBefore = `Before applying: ${title}`;
const applyAddress = /\/api\/diagrams\/[^/]+\/proposals\/[^/]+\/apply$/;

/** Adds a table, renames a column of users and deletes the coupons. */
const proposed: Operation[] = [
  {
    op: "table.add",
    table: {
      id: "wishlists",
      name: "wishlists",
      columns: [
        { id: "wishlists.id", name: "id", type: { name: "uuid", params: [], array_dims: 0 } },
      ],
    },
  },
  { op: "column.update", id: "users.email", set: { name: "email_address" } },
  { op: "table.delete", id: "coupons" },
];

const notices = (page: Page, text: string | RegExp): Locator =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const appliedNotice = (page: Page, person: string): Locator =>
  notices(page, `${person} applied the proposal ${title}.`);

async function proposeWishlists(request: APIRequestContext, origin: string): Promise<string> {
  return sendProposal(origin, await makeProposingToken(request), title, proposed);
}

/** Opens the proposal's review from the list. */
async function openReview(page: Page): Promise<void> {
  await openProposalsTab(page);
  await openProposal(page, title);
  await reviewOpenedProposal(page, title);
}

async function applyReview(page: Page): Promise<void> {
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
}

/** Changes the diagram as an edit of this person's own. */
async function changeDiagram(page: Page, change: Operation): Promise<void> {
  await handOverChanges(page, { title: "Theirs", operations: [change], undoLabel: "Theirs" });
  await expectReview(page, "Theirs");
  await applyReview(page);
}

/** Whether the server's diagram has all of the proposal, or nothing of it. */
async function expectStored(page: Page, isApplied: boolean): Promise<void> {
  await expect
    .poll(async () => {
      const { tables } = (await storedDocument(page)).document.schema;
      const email = tables
        .find(({ id }) => id === "users")
        ?.columns.find(({ id }) => id === "users.email")?.name;
      return [
        tables.some(({ name }) => name === "wishlists"),
        email === "email_address",
        !tables.some(({ id }) => id === "coupons"),
      ];
    })
    .toEqual([isApplied, isApplied, isApplied]);
}

async function readState(request: APIRequestContext, proposalId: string): Promise<string> {
  const answer = await request.get(`${proposalsAddress}/${proposalId}`);
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { state: string }).state;
}

/** Both have the diagram open, and the page shows the proposal's review. */
async function openForBoth(
  page: Page,
  request: APIRequestContext,
  browser: Browser,
  origin: string,
): Promise<{ adminPage: Page; proposalId: string }> {
  await shareShopWithMember(page, request, "edit");
  const proposalId = await proposeWishlists(request, origin);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await expectOpenCount(adminPage, 1);
  await openReview(page);
  return { adminPage, proposalId };
}

test("PR-02.2 PR-04.3 PR-04.4 both get it as one change, and one undo takes all of it back and offers Reopen", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage, proposalId } = await openForBoth(page, request, browser, server.origin);
  await applyReview(page);
  for (const openPage of [page, adminPage]) {
    await expect(card(openPage, "coupons")).toHaveCount(0);
    await expectOpenCount(openPage, 0);
  }
  await expect(appliedNotice(adminPage, member.name)).toBeVisible();
  await expect(appliedNotice(page, member.name)).toHaveCount(0);
  await expectStored(page, true);
  expect((await storedDiagram(page)).revision).toBe(2);
  await expect(proposalHead(page)).toContainText("Applied");

  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "Edit" })
    .click();
  await expect(
    page.getByRole("menuitem", { name: new RegExp(`^Undo Apply proposal ${title}`) }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  // It is not a step of the other person.
  await adminPage.keyboard.press("ControlOrMeta+z");
  await expectStored(page, true);

  await page.keyboard.press("ControlOrMeta+z");
  await expectStored(page, false);
  await expect(card(adminPage, "coupons")).toBeVisible();
  // The undo is a change like any other, so the proposal stays applied until somebody reopens it.
  expect(await readState(request, proposalId)).toBe("applied");
  const undone = notices(page, `Undone: Apply proposal ${title}`);
  await undone.getByRole("button", { name: "Reopen proposal" }).click();
  await expect(notices(page, `Reopened the proposal ${title}.`)).toBeVisible();
  await expectOpenCount(page, 1);
  await expectOpenCount(adminPage, 1);
  expect(await readState(request, proposalId)).toBe("open");
  await adminPage.context().close();
});

test("PR-04.4 after somebody else's change of it the undo is refused whole, with who and the version", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForBoth(page, request, browser, server.origin);
  await applyReview(page);
  await expect(appliedNotice(adminPage, member.name)).toBeVisible();
  await changeDiagram(adminPage, {
    op: "column.update",
    id: "users.email",
    set: { name: "mail" },
  });
  // Only what this tab knows of can keep its undo from being sent.
  await expect(card(page, "users").getByText("mail", { exact: true })).toBeVisible();
  const { revision } = await storedDiagram(page);
  expect(revision).toBe(3);
  await page.keyboard.press("ControlOrMeta+z");
  const refusal = `Cannot undo this step: ${admin.name} has changed part of it since. The diagram before it is the version "${versionBefore}".`;
  await expect(notices(page, refusal)).toBeVisible();
  expect((await storedDiagram(page)).revision).toBe(revision);
  await expect(card(page, "coupons")).toHaveCount(0);

  // The version that is named is there.
  const versions = await page.request.get(`/api/diagrams/${onlineShopId}/versions`);
  const names = ((await versions.json()) as { name: string }[]).map(({ name }) => name);
  expect(names).toEqual([versionBefore]);
  await adminPage.context().close();
});

test("PR-04.3 what the other person had waiting runs behind it, or is refused with a notice", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  await proposeWishlists(request, server.origin);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  const { page: adminPage, connection } = await openFollowedShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openReview(page);
  connection.holdAnswers();
  await applyReview(page);
  await expectStored(page, true);

  // Neither of these knows of it yet.
  await changeDiagram(adminPage, {
    op: "table.update",
    id: "orders",
    set: { comment: "Paid ones" },
  });
  await changeDiagram(adminPage, {
    op: "table.update",
    id: "coupons",
    set: { comment: "For friends" },
  });
  await expect.poll(() => connection.sentBatches.length).toBe(2);
  await expect.poll(() => connection.hasEveryAnswer()).toBe(true);
  connection.releaseAnswers();
  await expect(
    notices(adminPage, /"Theirs" was not applied: Bea Member deleted the table coupons\./),
  ).toBeVisible();
  await expect(card(adminPage, "coupons")).toHaveCount(0);
  const { document } = await storedDocument(page);
  expect(JSON.stringify(document)).toContain("Paid ones");
  expect(JSON.stringify(document)).not.toContain("For friends");
  await expectStored(page, true);
  await adminPage.context().close();
});

test("PR-04.4 a lost answer still makes one step, and a lost request can be tried again", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  await proposeWishlists(request, server.origin);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await openReview(page);

  await page.route(applyAddress, (route) => route.abort());
  await applyChanges(page).click();
  await expect(reviewNotice(page)).toHaveText("The server could not be reached.");
  await expect(reviewRefusal(page)).toHaveCount(0);
  await expect(applyChanges(page)).toBeEnabled();
  expect((await storedDiagram(page)).revision).toBe(1);

  await page.unroute(applyAddress);
  await page.route(applyAddress, async (route) => {
    await route.fetch();
    await route.abort();
  });
  await applyReview(page);
  await expectStored(page, true);
  expect((await storedDiagram(page)).revision).toBe(2);
  await page.keyboard.press("ControlOrMeta+z");
  await expectStored(page, false);
});

test("PR-05.4 a diagram that is another one by now is shown anew, and nothing was applied", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const proposalId = await proposeWishlists(request, server.origin);
  const connection = await followLiveConnection(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await openReview(page);
  connection.holdAnswers();
  await changeDiagram(adminPage, {
    op: "column.update",
    id: "users.email",
    set: { name: "mail" },
  });
  await expect.poll(async () => (await storedDiagram(page)).revision).toBe(2);

  await applyChanges(page).click();
  await expect(reviewNotice(page)).toHaveText(
    "The diagram has changed. This is the proposal on the diagram as it is now.",
  );
  expect(await readState(request, proposalId)).toBe("open");
  connection.releaseAnswers();
  await expect(reviewRow(page, "mail renamed to email_address")).toBeVisible();
  await applyReview(page);
  await expectStored(page, true);
  await adminPage.context().close();
});

test("PR-07.3 who sent it with their own token applies it in the review, and no address does", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const proposalId = await proposeWishlists(request, server.origin);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  const applying: string[] = [];
  adminPage.on("request", (sent) => {
    if (applyAddress.test(new URL(sent.url()).pathname)) {
      applying.push(sent.method());
    }
  });
  for (const more of ["", "&apply=1", "&apply=true&confirm=yes", "#apply"]) {
    await adminPage.goto("about:blank");
    await adminPage.goto(`${server.origin}/d/${onlineShopId}?proposal=${proposalId}${more}`);
    await expectReview(adminPage, title);
    await expect(applyChanges(adminPage)).toBeEnabled();
  }
  expect(applying).toEqual([]);
  // Neither does the address of the request itself when it is only opened.
  const opened = await adminPage.request.get(`${proposalsAddress}/${proposalId}/apply`);
  expect(opened.ok()).toBe(false);
  expect(await readState(request, proposalId)).toBe("open");
  expect((await storedDiagram(page)).revision).toBe(1);

  await applyReview(adminPage);
  await expectStored(page, true);
  expect(applying).toEqual(["POST"]);
  await adminPage.context().close();
});
