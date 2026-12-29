// Take to your AI around its text (AI-10.3, AI-10.7), on the design preview and the editor: no request
// while it is open, a browser that refuses to copy, the keyboard, axe, a narrow screen, and that its
// code is loaded when it is first opened.
import { expect, test, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { expectNoAxeViolations } from "./manage-access-pages";
import {
  answerField,
  copyTaken,
  openTakeToAi,
  questionField,
  readClipboard,
  readTakenText,
  scopeChoice,
  takenCopyStatus,
  takenText,
  takeToAiDialog,
} from "./take-to-ai-pages";

/** Only the text for a chat has the first, and only the dialog's words the second. */
const textMarker = "MY QUESTION";
const dialogMarker = "Copy a text about this diagram";

/** Everything the app loads by itself after it has started is there. */
async function whenPrefetched(page: Page): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true", {
    timeout: 20_000,
  });
}

for (const side of sides) {
  test(`AI-10.3 no request leaves the page while it is open and used (${side})`, async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openSample(page, side);
    await whenPrefetched(page);
    const requests: { method: string; url: string }[] = [];
    context.on("request", (request) => {
      if (request.url().startsWith("http")) {
        requests.push({ method: request.method(), url: request.url() });
      }
    });
    await openTakeToAi(page);
    // Opening it fetches the app's own files, with nothing in the address.
    const { origin } = new URL(page.url());
    for (const { method, url } of requests) {
      expect(method).toBe("GET");
      expect(url.startsWith(`${origin}/`), url).toBe(true);
      expect(url).toMatch(/\/_app\/[^?#]+$/);
    }

    requests.length = 0;
    await questionField(page).fill("A question about our secret table");
    await expect(takenText(page)).toContainText("our secret table");
    await copyTaken(page).click();
    await expect(takenCopyStatus(page)).toHaveText(/^The text is copied\./);
    expect(await readClipboard(page)).toContain("our secret table");
    await page.keyboard.press("Escape");
    await expect(takeToAiDialog(page)).toHaveCount(0);
    await openTakeToAi(page);
    // The preview starts a core of its own for each text, from the app's own files.
    const sent = requests.filter(({ method, url }) => {
      return method !== "GET" || !url.startsWith(`${origin}/`) || !/\/_app\/[^?#]+$/.test(url);
    });
    expect(sent).toEqual([]);
  });

  test(`AI-10.7 it works by keyboard (${side})`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openSample(page, side);
    await page.keyboard.press("ControlOrMeta+a");
    await openTakeToAi(page);
    await expect(questionField(page)).toBeFocused();
    await page.keyboard.type("What is missing?");
    await page.keyboard.press("Shift+Tab");
    await expect(scopeChoice(page, "Selection")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(scopeChoice(page, "Whole diagram")).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(questionField(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(takenText(page)).toBeFocused();
    await expect(copyTaken(page)).toBeEnabled();
    await page.keyboard.press("Tab");
    await expect(answerField(page)).toBeFocused();
    // Show changes is off while there is no answer.
    await page.keyboard.press("Tab");
    await expect(takeToAiDialog(page).getByRole("button", { name: "Close" }).first()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(copyTaken(page)).toBeFocused();
    const text = await readTakenText(page);
    await page.keyboard.press("Enter");
    await expect(takenCopyStatus(page)).toHaveText(/^The text is copied\./);
    expect(await readClipboard(page)).toBe(text);
    await page.keyboard.press("Escape");
    await expect(takeToAiDialog(page)).toHaveCount(0);
  });

  for (const width of [1280, 320]) {
    test(`AI-10.7 axe finds nothing in both themes, ${width} px wide (${side})`, async ({
      page,
    }) => {
      // The sample is opened on a wide screen, where its tables are in view.
      await page.setViewportSize({ width: 1280, height: 800 });
      await openSample(page, side);
      await openTakeToAi(page);
      await page.setViewportSize({ width, height: 640 });
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveClass(
          colorScheme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/,
        );
        await expectNoAxeViolations(page, `Take to your AI (${colorScheme})`);
      }
      await expect(copyTaken(page)).toBeInViewport({ ratio: 1 });
      const dialogBox = (await takeToAiDialog(page).boundingBox())!;
      expect(dialogBox.x).toBeGreaterThanOrEqual(0);
      expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(width);
      for (const element of [takeToAiDialog(page), takenText(page)]) {
        expect(await element.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
      }
    });
  }

  test(`AI-10.7 none of its code is loaded before it is opened (${side})`, async ({ page }) => {
    const scriptAddresses = new Set<string>();
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith(".js")) {
        scriptAddresses.add(request.url());
      }
    });
    const scriptsWith = async (marker: string) => {
      const found: string[] = [];
      for (const address of scriptAddresses) {
        const answer = await page.request.get(address);
        if ((await answer.text()).includes(marker)) {
          found.push(address);
        }
      }
      return found;
    };
    await openSample(page, side);
    await whenPrefetched(page);
    expect(scriptAddresses.size).toBeGreaterThan(0);
    expect(await scriptsWith(textMarker)).toEqual([]);
    expect(await scriptsWith(dialogMarker)).toEqual([]);

    await openTakeToAi(page);
    expect(await scriptsWith(textMarker)).toHaveLength(1);
    expect(await scriptsWith(dialogMarker)).toHaveLength(1);
  });
}

test("AI-10.2 where the browser does not copy, the text is selected to copy by hand", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await openSample(page, "real");
  await openTakeToAi(page);
  await copyTaken(page).click();
  await expect(takenCopyStatus(page)).toContainText("The browser did not copy the text.");
  await expect(takenText(page)).toBeFocused();
  const selectedText = await page.evaluate(() => getSelection()?.toString() ?? "");
  expect(selectedText).toMatch(/^This is about the schema of my PostgreSQL database\. /);
  expect(selectedText).toContain("## Ids");
});

// Pictures to look at, which CI keeps for a day (ci.yml, e2e); they are compared with nothing.
for (const [screen, viewport] of [
  ["laptop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`Take to your AI on a ${screen}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSample(page, "preview");
    await openTakeToAi(page);
    await page.setViewportSize(viewport);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.screenshot({
        path: `test-results/pictures/take-to-ai-${screen}-${colorScheme}.png`,
      });
    }
  });
}
