// The card Arrange tables (AI-06.7) in the editor against the design preview's, pixel for pixel in both themes
// (CV-19), and where both put the tables. Beside `design-parity-assistant-findings.spec.ts`, since the
// static build of `tests/e2e` has no assistant.
import type { Page } from "@playwright/test";

import { fakeChat } from "../../src/lib/features/assistant/fake-chats";
import type { AssistantAnswer } from "../../src/lib/features/assistant/assistant-chat";
import { boxOf, card } from "../e2e/canvas-behavior-pages";
import {
  compareElements,
  expectNoDifferences,
  themes,
  type Comparison,
} from "../e2e/design-parity-pages";
import {
  announcement,
  answerAsPreview,
  arrangeButton,
  arrangeCard,
  askAssistant,
  assistantButton,
  assistantField,
  assistantTab,
  openAssistantPreview,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";

// As in design-parity-assistant.spec.ts.
test.use({ launchOptions: { args: ["--disable-lcd-text"] } });

/** Where the arranged tables stand from a table that stays. */
async function placesFromUsers(page: Page): Promise<number[]> {
  await page.bringToFront();
  await page.keyboard.press("Shift+1");
  await page.waitForTimeout(500);
  const users = await boxOf(card(page, "users"));
  const places: number[] = [];
  for (const tableId of ["orders", "order_items", "coupons"]) {
    const box = await boxOf(card(page, tableId));
    places.push(Math.round(box.x - users.x), Math.round(box.y - users.y));
  }
  return places;
}

for (const theme of themes) {
  test(`AI-06.7 and CV-19.4 the card that arranges tables matches the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const [question, answer] = fakeChat("assistant-arrange")!.messages;
    const { text, layout } = answer as AssistantAnswer;
    await storeOnlineShop(real);
    await answerAsPreview(real, [
      { type: "text", text },
      { type: "layout", table_ids: layout!.tableIds, group_ids: layout!.groupIds },
    ]);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.setViewportSize({ width: 1440, height: 1200 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openOnlineShop(real);
    await assistantTab(real).click();
    await assistantButton(real, "Continue").click();
    await askAssistant(real, question!.text);
    await expect(announcement(real)).toHaveText("The answer is finished.");
    await preview.bringToFront();
    await openAssistantPreview(preview, "assistant-arrange");

    const comparisons: Comparison[] = [];
    const compare = async (label: string) => {
      for (const page of [preview, real]) {
        await page.bringToFront();
        await assistantField(page).focus();
        await assistantField(page).blur();
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.fonts.ready);
        // Where the dots of an underline begin differs with how the page came to draw it.
        await page.locator("[data-locates-table]").evaluateAll((buttons) => {
          for (const button of buttons as HTMLElement[]) {
            button.style.textDecorationStyle = "solid";
          }
        });
        await page.waitForTimeout(300);
      }
      const selector = "[data-arrange]";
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
    await compare("the card");
    for (const page of [preview, real]) {
      await page.bringToFront();
      await arrangeButton(page).click();
      await expect(arrangeCard(page)).toContainText("The tables are arranged.");
    }
    await compare("the card once it arranged");
    expectNoDifferences(comparisons);
    expect(await placesFromUsers(real)).toEqual(await placesFromUsers(preview));
  });
}
