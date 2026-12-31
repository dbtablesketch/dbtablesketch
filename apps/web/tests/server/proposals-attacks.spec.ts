// Texts that attack, from a program and from the people around it (PR-02.4), against the real binary: in the
// list, the head, the review with every name of the patch, the notices, the undo step and the version. The
// preview has each text alone, with Markdown too (`proposals-preview.spec.ts`).
import type { Operation } from "@dbtablesketch/core-protocol";
import type { APIRequestContext, Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import {
  applyChanges,
  changeReview,
  nextReviewStep,
  reviewList,
  reviewRefusal,
  reviewTitle,
} from "../e2e/change-review-pages";
import { openHistoryTab, versionNames } from "../e2e/version-pages";
import { shareShopWithMember } from "./access-steps";
import { applyReview } from "./applied-proposal-steps";
import {
  attackOperations,
  followAttacks,
  imageText,
  readTracesInReviewList,
  readTracesOfAttacks,
} from "./attack-steps";
import { onlineShopId, openOnlineShop, storedDocument } from "./diagram-steps";
import { openShopForAdmin } from "./live-steps";
import {
  expectOpenCount,
  makeProposingToken,
  openProposalsTab,
  proposalButton,
  proposalHead,
  proposalListTab,
  proposalRows,
  proposalsAddress,
  proposalsPanel,
  reviewHead,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Those that are short enough for a title. */
const titles = attackTexts.filter((text) => [...text].length <= 80);
const allTexts = attackTexts.join("\n\n");
const onClickText = '<b onclick="alert(1)">';

/** Names of what the assistant's operations do not have: a group, a new column and an index. */
const moreOperations: Operation[] = [
  {
    op: "group.add",
    group: { id: "new_group", name: imageText },
    member_ids: ["new_table_0", "new_table_1"],
  },
  {
    op: "column.add",
    table_id: "users",
    column: { id: "new_users_column", name: imageText, comment: allTexts },
  },
  { op: "table.update", id: "orders", set: { name: onClickText, comment: imageText } },
  { op: "column.update", id: "users.email", set: { name: onClickText } },
];

async function rename(person: APIRequestContext, name: string): Promise<void> {
  expect((await person.patch("/api/account", { data: { name } })).status()).toBe(200);
}

const textsOf = (page: Page, selector: string) =>
  proposalsPanel(page)
    .locator(selector)
    .evaluateAll((elements) => elements.map((element) => element.textContent));

async function openById(page: Page, proposalId: string): Promise<void> {
  await page.locator(`#proposal-row-${proposalId}`).click();
  await expect(page.locator(`[data-proposal-head="${proposalId}"]`)).toBeVisible();
}

test("PR-02.4 attack texts as title, message, reason and names of people do nothing in the list and the head", async ({
  page,
  request,
  server,
}) => {
  test.setTimeout(180_000);
  await shareShopWithMember(page, request, "edit");
  await rename(request, imageText);
  const token = await makeProposingToken(request);
  const { dialogs, foreignRequests } = followAttacks(page, server.origin);
  const sent: { id: string; text: string }[] = [];
  for (const text of titles) {
    const id = await sendProposal(server.origin, token, text, undefined, onlineShopId, text);
    sent.push({ id, text });
  }
  const newestFirst = sent.map(({ text }) => text).toReversed();
  await openOnlineShop(page);
  await openProposalsTab(page);
  await expect(proposalRows(page)).toHaveCount(titles.length);
  expect(await textsOf(page, "[data-proposal-title]")).toEqual(newestFirst);
  expect(new Set(await textsOf(page, "[data-proposal-sender] bdi"))).toEqual(new Set([imageText]));
  expect(await readTracesOfAttacks(page)).toEqual([]);

  // With line breaks, all of them are a message as long as the server takes.
  const longId = await sendProposal(
    server.origin,
    token,
    "All at once",
    undefined,
    onlineShopId,
    allTexts,
  );
  await expect(proposalRows(page)).toHaveCount(titles.length + 1);
  await openById(page, longId);
  expect(await textsOf(page, "[data-proposal-message]")).toEqual([allTexts]);
  expect(await readTracesOfAttacks(page)).toEqual([]);
  await proposalButton(page, "Back").click();

  for (const { id, text } of sent) {
    const declined = await request.post(`${proposalsAddress}/${id}/decline`, {
      data: { reason: text },
    });
    expect(declined.status()).toBe(200);
  }
  await expectOpenCount(page, 1);
  await proposalListTab(page, "Closed").click();
  await expect(proposalRows(page)).toHaveCount(titles.length);
  for (const { id, text } of sent) {
    await openById(page, id);
    for (const part of ["title", "message", "decline-reason"]) {
      await expect
        .poll(() => textsOf(page, `[data-proposal-${part}]`), `${part} ${text}`)
        .toEqual([text]);
    }
    expect(await textsOf(page, "[data-proposal-closed-by] bdi")).toEqual([imageText]);
    expect(await readTracesOfAttacks(page)).toEqual([]);
    await expect(proposalsPanel(page).getByRole("link")).toHaveCount(0);
    await proposalButton(page, "Back").click();
  }

  // What was to run or load would have by now.
  await page.waitForLoadState("networkidle");
  expect(dialogs).toEqual([]);
  expect(foreignRequests).toEqual([]);
});

test("PR-02.4 attack texts as names do nothing in the review, the notices, the undo step and the version", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(180_000);
  await shareShopWithMember(page, request, "edit");
  await rename(request, onClickText);
  await rename(page.request, imageText);
  const token = await makeProposingToken(request);
  const adminPage = await openShopForAdmin(browser, server.origin);
  const pages = [page, adminPage];
  const followed = pages.map((openPage) => followAttacks(openPage, server.origin));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  const expectNoTraces = async () => {
    for (const openPage of pages) {
      expect(await readTracesOfAttacks(openPage)).toEqual([]);
    }
  };
  const openReviewByLink = async (proposalId: string) => {
    await page.goto(`/d/${onlineShopId}?proposal=${proposalId}`);
    await expect(reviewTitle(page)).toHaveText(imageText);
    await expect(reviewList(page)).toContainText("alert(1)");
  };

  const proposalId = await sendProposal(server.origin, token, imageText, [
    ...attackOperations,
    ...moreOperations,
  ]);
  await openReviewByLink(proposalId);
  await expect(reviewHead(page)).toContainText(onClickText);
  // The notes make it too high for every table to be in view. The first change is in one.
  await nextReviewStep(page).click();
  await expect(changeReview(page).locator("[data-table-node]").first()).toBeVisible();
  expect(await readTracesInReviewList(page)).toEqual([]);
  await expect(reviewHead(page).getByRole("link")).toHaveCount(0);

  await applyReview(page);
  await expect(
    adminPage
      .locator("[data-sonner-toast]")
      .filter({ hasText: `${imageText} applied the proposal ${imageText}.` }),
  ).toBeVisible();
  await expect
    .poll(async () => (await storedDocument(page)).document.schema.tables.map(({ name }) => name))
    .toEqual(expect.arrayContaining(attackTexts));
  await expectNoTraces();
  await openHistoryTab(page);
  await expect(versionNames(page)).toHaveText([`Before applying: ${imageText}`]);
  await expectNoTraces();

  // What does not fit is said with the names, here of a table that is gone.
  const { document } = await storedDocument(page);
  const namedTable = document.schema.tables.find(({ name }) => name === imageText);
  const misfitId = await sendProposal(server.origin, token, imageText, [
    {
      op: "column.add",
      table_id: namedTable?.id ?? "",
      column: { id: "misfit_column", name: onClickText },
    },
  ]);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: `Undone: Apply proposal ${imageText}` }),
  ).toBeVisible();
  await expect
    .poll(async () => (await storedDocument(page)).document.schema.tables.map(({ name }) => name))
    .not.toContain(imageText);
  await expectNoTraces();

  await openReviewByLink(misfitId);
  await expect(reviewRefusal(page)).toHaveText(
    `Add column ${onClickText}: the table ${imageText} was deleted.`,
  );
  await expect(applyChanges(page)).toBeDisabled();
  expect(await readTracesInReviewList(page)).toEqual([]);
  await expect(proposalHead(page)).toBeAttached();

  for (const openPage of pages) {
    await openPage.waitForLoadState("networkidle");
  }
  for (const { dialogs, foreignRequests } of followed) {
    expect(dialogs).toEqual([]);
    expect(foreignRequests).toEqual([]);
  }
  await adminPage.context().close();
});
