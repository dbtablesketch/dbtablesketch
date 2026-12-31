// The AI tab in the editor against the design preview's, pixel for pixel in both themes (CV-19): the
// menu that opens it, the consent, an empty chat and an answer. The other states are pictures of the
// preview to look at, which CI keeps for a day (ci.yml, server-e2e).
import type { Page } from "@playwright/test";

import { fakeChat, fakeProvider } from "../../src/lib/features/assistant/fake-chats";
import {
  compareElements,
  expectNoDifferences,
  themes,
  type Comparison,
} from "../e2e/design-parity-pages";
import { setUpThroughApi } from "./account-steps";
import {
  aiMenuButton,
  announcement,
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  openAiMenu,
  openAssistantPreview,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { rightPanel } from "./discussion-steps";
import { expect, test } from "./server-fixture";

// Letters with gray edges in both pages. The colored edges reach one pixel out of a letter's box, and the
// browser cuts them off or not with how much of the page it paints anew: no difference of the two.
test.use({ launchOptions: { args: ["--disable-lcd-text"] } });

const viewNames = [
  "assistant",
  "assistant-empty",
  "assistant-no-tables",
  "assistant-consent",
  "assistant-words",
  "assistant-counting",
  "assistant-left-out",
  "assistant-cut-off",
  "assistant-stopped",
  "assistant-applied",
  "assistant-broke-off",
  "assistant-limit",
  "assistant-long-chat",
  "assistant-not-kept",
  "assistant-read-only",
  "assistant-not-saved",
];

/** Has the page's server name the preview's provider and give the preview's answer. */
async function answerAsPreview(page: Page, answerText: string): Promise<void> {
  await page.route("**/api/auth/session", async (route) => {
    const response = await route.fetch();
    const session = (await response.json()) as Record<string, unknown>;
    await route.fulfill({ response, json: { ...session, assistant: fakeProvider } });
  });
  await page.route("**/assistant/answers", (route) => {
    const events = [
      { type: "text", text: answerText },
      { type: "ended", messages_left: 3 },
    ];
    return route.fulfill({
      contentType: "text/event-stream",
      body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    });
  });
}

for (const theme of themes) {
  test(`AI-01.7 and CV-19.4 the editor's AI tab matches the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const [question, answer] = fakeChat("assistant-words")!.messages;
    await storeOnlineShop(real);
    await answerAsPreview(real, answer!.text);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openOnlineShop(real);

    const comparisons: Comparison[] = [];
    const compare = async (label: string, selector: string) => {
      for (const page of [preview, real]) {
        await page.bringToFront();
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
      }
      comparisons.push(
        await compareElements(
          testInfo,
          { page: preview },
          { page: real },
          `${label}, ${theme}`,
          selector,
          selector,
        ),
      );
    };
    const panel = "[data-assistant-panel]";

    await preview.bringToFront();
    await openAssistantPreview(preview, "assistant-consent");
    await real.bringToFront();
    await assistantTab(real).click();
    await expect(assistantButton(real, "Continue")).toBeVisible();
    await compare("the consent", panel);
    // Its own tab only: Issues counts what the core finds, and the preview's sample has a list of its own.
    // The editor has Proposals too, so without the other tabs both begin at the same part of a pixel.
    const tabInPanel = '[data-editor-region="right-panel"] [role="tab"]';
    const compareWithStyle = async (content: string, label: string, selector: string) => {
      const addedStyles = await Promise.all(
        [preview, real].map((page) => page.addStyleTag({ content })),
      );
      await compare(label, selector);
      for (const addedStyle of addedStyles) {
        await addedStyle.evaluate((style) => (style as HTMLStyleElement).remove());
      }
    };
    await compareWithStyle(
      `${tabInPanel}[aria-selected="false"] { display: none !important; }`,
      "the tab",
      `${tabInPanel}[aria-selected="true"]`,
    );

    for (const page of [preview, real]) {
      await page.bringToFront();
      await openAiMenu(page);
    }
    // Outside of the menu's round corners its picture has the canvas behind it, which is another one here.
    await compareWithStyle(
      // By opacity, which nothing inside of an element can take back for itself.
      `body *:not([role="menu"], [role="menu"] *, :has([role="menu"])) { opacity: 0 !important; }`,
      "the AI menu",
      '[role="menu"]',
    );
    for (const page of [preview, real]) {
      await page.bringToFront();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(aiMenuButton(page)).toBeFocused();
    }

    await preview.bringToFront();
    await openAssistantPreview(preview, "assistant-empty");
    await real.bringToFront();
    await assistantButton(real, "Continue").click();
    await assistantField(real).blur();
    await compare("an empty chat", panel);

    await preview.bringToFront();
    await openAssistantPreview(preview, "assistant-words");
    await real.bringToFront();
    await askAssistant(real, question!.text);
    await expect(announcement(real)).toHaveText("The answer is finished.");
    await assistantField(real).blur();
    await expect(assistantPanel(real)).toContainText("3 messages left today");
    // Where the dots of an underline begin differs with how the page came to draw it.
    for (const page of [preview, real]) {
      await expect(page.locator("[data-locates-table]").first()).toHaveCSS(
        "text-decoration-style",
        "dotted",
      );
      await page.locator("[data-locates-table]").evaluateAll((buttons) => {
        for (const button of buttons as HTMLElement[]) {
          button.style.textDecorationStyle = "solid";
        }
      });
    }
    await compare("an answer", panel);

    expectNoDifferences(comparisons);
  });
}

test.describe("pictures", () => {
  test.beforeEach(({ request }) => setUpThroughApi(request));

  for (const viewName of viewNames) {
    test(`Pictures of the preview's ${viewName}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openAssistantPreview(page, viewName);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.evaluate(() => document.fonts.ready);
        await rightPanel(page).screenshot({
          path: `test-results/pictures/${viewName}-${colorScheme}.png`,
        });
      }
    });
  }

  for (const [screen, viewport] of [
    ["small-window", { width: 1024, height: 768 }],
    ["phone", { width: 390, height: 844 }],
  ] as const) {
    for (const viewName of ["assistant", "assistant-consent"]) {
      test(`Pictures of the preview's ${viewName} on a ${screen}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await openAssistantPreview(page, viewName);
        for (const colorScheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
          await page.screenshot({
            path: `test-results/pictures/${viewName}-${screen}-${colorScheme}.png`,
          });
        }
      });
    }
  }
});
