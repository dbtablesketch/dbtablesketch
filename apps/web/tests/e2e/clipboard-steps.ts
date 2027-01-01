// What a test reads from the system's clipboard.
import type { BrowserContext, Page } from "@playwright/test";

import { browserNameOf } from "./browser-abilities";

/** The permissions each browser has a name for; Firefox is asked with a setting (other-browsers.ts). */
const clipboardPermissions: Record<string, string[]> = {
  chromium: ["clipboard-read", "clipboard-write"],
  webkit: ["clipboard-read"],
  firefox: [],
};

/** Lets the test read the clipboard, and in Chromium write it without a click. */
export async function allowClipboard(context: BrowserContext): Promise<void> {
  const permissions = clipboardPermissions[browserNameOf(context)] ?? [];
  if (permissions.length > 0) {
    await context.grantPermissions(permissions);
  }
}

/** The clipboard's text with the line ends the app wrote: Windows hands them back as `\r\n`. */
export async function readClipboardText(page: Page): Promise<string> {
  const text = await page.evaluate(() => navigator.clipboard.readText());
  return text.replaceAll("\r\n", "\n");
}
