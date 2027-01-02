// What not every browser has. A test that needs it skips itself through these, so the report of
// platforms.yml names it with the reason.
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

export function browserNameOf(context: BrowserContext): string {
  // A context with a profile of its own has no browser; only Chromium's tests open one.
  return context.browser()?.browserType().name() ?? "chromium";
}

export const isChromium = (page: Page) => browserNameOf(page.context()) === "chromium";
export const isFirefox = (page: Page) => browserNameOf(page.context()) === "firefox";
export const isWebKit = (page: Page) => browserNameOf(page.context()) === "webkit";

/**
 * Tab, or Shift+Tab, to the next button or other control. Safari's Tab goes to text fields alone, and
 * Option+Tab to every control, unless the person turned that around in its settings.
 */
export async function pressTab(page: Page, direction: "forward" | "backward" = "forward") {
  const option = isWebKit(page) ? "Alt+" : "";
  await page.keyboard.press(`${option}${direction === "backward" ? "Shift+" : ""}Tab`);
}

/**
 * Opens a menu with Enter on its button, once the button is in view as it is for a person. WebKit scrolls
 * to what got the focus a moment later, and not at all when a menu has taken the focus by then: the menu
 * then opens at its button below the window and stays there.
 */
export async function openMenuWithEnter(menuButton: Locator): Promise<void> {
  await menuButton.focus();
  await expect(menuButton).toBeInViewport();
  await menuButton.press("Enter");
}

/**
 * A point as near as the page's window has it. Playwright's Firefox reports a mouse that is outside the
 * window at another place than where it went.
 */
export function withinWindow(
  page: Page,
  { x, y }: { x: number; y: number },
): { x: number; y: number } {
  const { width, height } = page.viewportSize()!;
  return { x: Math.min(Math.max(x, 1), width - 2), y: Math.min(Math.max(y, 1), height - 2) };
}

/**
 * Backspace, for a test that presses it where it does nothing. Playwright's WebKit then goes one page
 * back, which Safari itself does not.
 */
export const idleBackspace = (page: Page): string[] => (isWebKit(page) ? [] : ["Backspace"]);

/** For tests of linked files: the app offers This device only where the browser can write a file. */
export function needsFilesOnDevice(page: Page): void {
  test.skip(
    !isChromium(page),
    "Firefox and Safari have no File System Access API, so the app links no files there (PG-09.2).",
  );
}

/** For tests of a file the system hands to the installed app. */
export function needsLaunchQueue(page: Page): void {
  test.skip(!isChromium(page), "Only Chromium hands files to an installed app (PG-18.7).");
}

/** For tests that read the browser's own measurements. */
export function needsChromiumMeasurements(page: Page): void {
  test.skip(!isChromium(page), "Only Chromium reports long tasks and what they were spent on.");
}
