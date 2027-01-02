// Steps in the Proposals tab of the right panel, for the design preview and the real editor.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { changeReview, expectReview } from "../e2e/change-review-pages";
import { readTeamId } from "./access-steps";
import { admin } from "./account-steps";
import { makeTeamTokenThroughApi } from "./api-token-steps";
import { openDesignPreview } from "./design-preview-steps";
import { onlineShopId } from "./diagram-steps";
import { rightPanel } from "./discussion-steps";

export const proposalsAddress = `/api/diagrams/${onlineShopId}/proposals`;

/** Its name goes on with the number of open proposals. */
export const proposalsTab = (page: Page): Locator =>
  rightPanel(page).getByRole("tab", { name: /^Proposals/ });
export const proposalsPanel = (page: Page): Locator => page.locator("[data-proposals-panel]");
export const proposalButton = (page: Page, name: string): Locator =>
  proposalsPanel(page).getByRole("button", { name, exact: true });

/** The tab of the list with the open or the closed proposals. */
export const proposalListTab = (page: Page, name: "Open" | "Closed"): Locator =>
  proposalsPanel(page).getByRole("tab", { name, exact: true });
/** The rows of the list, in its order. */
export const proposalRows = (page: Page): Locator =>
  proposalsPanel(page).locator("[data-proposal-row]");
export const proposalRow = (page: Page, title: string): Locator =>
  proposalRows(page).filter({ hasText: title });
export const proposalHead = (page: Page): Locator =>
  proposalsPanel(page).locator("[data-proposal-head]");

/** Opens the design preview at one of the made-up views (`fake-proposals.ts`). */
export async function openProposalsPreview(page: Page, viewName = "proposals"): Promise<void> {
  await openDesignPreview(page, `?show=${viewName}`);
  await expect(proposalsPanel(page)).toBeVisible();
}

export async function openProposal(page: Page, title: string): Promise<void> {
  await proposalRow(page, title).getByRole("button").click();
  await expect(proposalHead(page)).toBeVisible();
}

/** Shows the opened proposal on the diagram. */
export async function reviewOpenedProposal(page: Page, title: string): Promise<void> {
  await proposalButton(page, "Review changes").click();
  await expectReview(page, title);
}

/** What stands above the list of changes in a proposal's review. */
export const reviewHead = (page: Page): Locator =>
  changeReview(page).locator("[data-proposal-head]");
export const reviewHeadButton = (page: Page, name: string): Locator =>
  reviewHead(page).getByRole("button", { name, exact: true });

/** The question before Apply without a live connection (PR-04.8). */
export const applyQuestion = (page: Page): Locator =>
  page.getByRole("dialog", { name: "Apply this proposal?" });

/** Opens the tab in the editor, with its list there. */
export async function openProposalsTab(page: Page): Promise<void> {
  await proposalsTab(page).click();
  await expect(proposalListTab(page, "Open")).toBeVisible();
}

/** The tab's name with the number of open proposals, and none at zero. */
export async function expectOpenCount(page: Page, count: number): Promise<void> {
  await expect(proposalsTab(page)).toHaveAccessibleName(
    count === 0 ? "Proposals" : new RegExp(`^Proposals\\s*${count}\\s*open$`),
  );
}

/** A token of the admin for the team of `shareShopWithMember`, with which a program proposes. */
export async function makeProposingToken(request: APIRequestContext): Promise<string> {
  const teamId = await readTeamId(request);
  return makeTeamTokenThroughApi(request, teamId, "Schema script", admin.password, "read_write");
}

const newColumn: Operation[] = [
  { op: "column.add", table_id: "users", column: { id: "born_on", name: "born_on" } },
];

/** A program with this token proposes a column, or other changes, for the online shop or another diagram. Returns its id. */
export async function sendProposal(
  origin: string,
  tokenText: string,
  title: string,
  operations: Operation[] = newColumn,
  diagramId = onlineShopId,
  message: string | null = null,
): Promise<string> {
  const answer = await fetch(`${origin}/v1/diagrams/${diagramId}/proposals`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenText}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      message,
      patch: { version: 1, ops: operations },
    }),
  });
  expect(answer.status).toBe(201);
  return ((await answer.json()) as { data: { id: string } }).data.id;
}
