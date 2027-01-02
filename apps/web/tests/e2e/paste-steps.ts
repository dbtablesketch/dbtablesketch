// A paste as the browser sends it, made by a test.
import type { Locator } from "@playwright/test";

/** Pastes text into an element as the clipboard would. */
export const pasteText = (target: Locator, text: string): Promise<void> =>
  target.evaluate((element, pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pasted);
    const paste = new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true });
    if (paste.clipboardData?.getData("text/plain") !== pasted) {
      // Firefox leaves out the data that a made event is given. A real paste has it.
      Object.defineProperty(paste, "clipboardData", { value: clipboardData });
    }
    element.dispatchEvent(paste);
  }, text);
