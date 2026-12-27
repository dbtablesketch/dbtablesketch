// Steps of the audit log's pages (SV-12.7), shared by the design preview and the server build.
import { expect, type Page } from "@playwright/test";

export const auditEvents = (page: Page) =>
  page.getByRole("list", { name: "Events" }).getByRole("listitem");
export const auditCount = (page: Page) => page.getByTestId("audit-count");
export const showMoreButton = (page: Page) => page.getByRole("button", { name: "Show more" });
export const personSearch = (page: Page) => page.getByRole("combobox", { name: "Person" });
export const kindChoice = (page: Page) => page.getByLabel("What happened");

/** Goes through a log of 120 events with the keyboard alone: 50, 100, then all of them. */
export async function readThreePagesByKeyboard(page: Page): Promise<void> {
  await expect(auditEvents(page)).toHaveCount(50);
  await expect(auditCount(page)).toHaveText("The newest 50 events are shown.");
  await showMoreButton(page).press("Enter");
  await expect(auditEvents(page)).toHaveCount(100);
  await expect(showMoreButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(auditEvents(page)).toHaveCount(120);
  await expect(auditCount(page)).toHaveText("120 events, no more.");
  await expect(showMoreButton(page)).toHaveCount(0);
  await expect(auditEvents(page).nth(100)).toBeFocused();
}

/** Filters by the person with the keyboard alone. */
export async function choosePersonByKeyboard(
  page: Page,
  typedText: string,
  name: string,
): Promise<void> {
  await personSearch(page).focus();
  await page.keyboard.type(typedText);
  await expect(page.getByRole("option", { name })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: `Remove the filter by ${name}` })).toBeFocused();
}
