// Shared steps of the tests that apply a proposal in the editor (PR-04): one that adds, changes and deletes.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { APIRequestContext, Locator, Page } from "@playwright/test";

import { applyChanges, changeReview } from "../e2e/change-review-pages";
import { storedDocument } from "./diagram-steps";
import {
  makeProposingToken,
  openProposal,
  openProposalsTab,
  proposalsAddress,
  reviewOpenedProposal,
  sendProposal,
} from "./proposal-steps";
import { expect } from "./server-fixture";

export const title = "Add wishlists";
export const versionBefore = `Before applying: ${title}`;
export const applyAddress = /\/api\/diagrams\/[^/]+\/proposals\/[^/]+\/apply$/;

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

/** The table it adds, on any canvas of the page. The server gives it an id of its own. */
export const wishlistsCard = (page: Page): Locator =>
  page.locator("[data-table-node]").filter({ hasText: "wishlists" });

export async function proposeWishlists(
  request: APIRequestContext,
  origin: string,
): Promise<string> {
  return sendProposal(origin, await makeProposingToken(request), title, proposed);
}

/** Opens the proposal's review from the list. */
export async function openReview(page: Page): Promise<void> {
  await openProposalsTab(page);
  await openProposal(page, title);
  await reviewOpenedProposal(page, title);
}

export async function applyReview(page: Page): Promise<void> {
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
}

/** Whether the server's diagram has all of the proposal, or nothing of it. */
export async function expectStored(page: Page, isApplied: boolean): Promise<void> {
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

export async function readState(request: APIRequestContext, proposalId: string): Promise<string> {
  const answer = await request.get(`${proposalsAddress}/${proposalId}`);
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { state: string }).state;
}
