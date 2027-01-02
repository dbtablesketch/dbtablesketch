// Key presses as a keyboard with another layout reports them (NV-09.2): Playwright's own keyboard types
// with a US layout.
import type { Page } from "@playwright/test";

export type LayoutKeyEvent = {
  key: string;
  code: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
};

/** Sends one key press the way a keyboard with another layout reports it. */
export async function pressOnLayout(page: Page, keyEvent: LayoutKeyEvent): Promise<void> {
  await page.evaluate((pressed) => {
    const eventOptions = {
      key: pressed.key,
      code: pressed.code,
      ctrlKey: pressed.ctrlKey ?? false,
      shiftKey: pressed.shiftKey ?? false,
      altKey: pressed.altKey ?? false,
      bubbles: true,
      cancelable: true,
    };
    document.body.dispatchEvent(new KeyboardEvent("keydown", eventOptions));
    document.body.dispatchEvent(new KeyboardEvent("keyup", eventOptions));
  }, keyEvent);
}
