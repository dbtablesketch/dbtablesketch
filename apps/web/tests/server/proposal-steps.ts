// Steps in the Proposals tab of the right panel, for the design preview and the real editor.
import { expect, type Locator, type Page } from "@playwright/test";

import { rightPanel } from "./discussion-steps";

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
  await page.goto(`/draw/d/online-shop?show=${viewName}`);
  await expect(proposalsPanel(page)).toBeVisible();
}

export async function openProposal(page: Page, title: string): Promise<void> {
  await proposalRow(page, title).getByRole("button").click();
  await expect(proposalHead(page)).toBeVisible();
}
