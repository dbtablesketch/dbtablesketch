// What a test reads from the system's clipboard.
import type { Page } from "@playwright/test";

/** The clipboard's text with the line ends the app wrote: Windows hands them back as `\r\n`. */
export async function readClipboardText(page: Page): Promise<string> {
  const text = await page.evaluate(() => navigator.clipboard.readText());
  return text.replaceAll("\r\n", "\n");
}
