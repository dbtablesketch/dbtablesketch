// Steps for Help > Install app (PG-18.6), with an offer to install that the test makes up.
import { expect, type Locator, type Page } from "@playwright/test";

/** Sends the page the browser's offer; `promptCount` counts how often the app then asks. */
export function offerToInstall(page: Page): Promise<{ isOwnBarPrevented: boolean }> {
  return page.evaluate(() => {
    const counter = window as Window & { installPromptCount?: number };
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {
        counter.installPromptCount = (counter.installPromptCount ?? 0) + 1;
        return { outcome: "dismissed" };
      },
    });
    window.dispatchEvent(offer);
    return { isOwnBarPrevented: offer.defaultPrevented };
  });
}

export function promptCount(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as Window & { installPromptCount?: number }).installPromptCount ?? 0,
  );
}

export async function openHelpMenu(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "Help" })
    .click();
}

export const installEntry = (page: Page): Locator =>
  page.getByRole("menuitem", { name: "Install app" });

/** The open Help menu leads from what explains the app to the app itself, in both editors. */
export async function expectHelpEntriesInOrder(page: Page): Promise<void> {
  await expect(page.getByRole("menuitem")).toHaveText([
    /Keyboard shortcuts/,
    /Documentation/,
    /Take the tour/,
    /Install app/,
    /About DBTableSketch/,
  ]);
}

/** Opens the command palette and types into its search. */
export async function searchInPalette(page: Page, searchText: string): Promise<void> {
  await page.keyboard.press("ControlOrMeta+k");
  await page
    .getByRole("dialog", { name: "Command palette" })
    .getByRole("combobox", { name: "Search actions, tables and columns" })
    .fill(searchText);
}
