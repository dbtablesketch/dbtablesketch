// The cards of a review in the editor against the design preview's, pixel for pixel in both themes (CV-19),
// and pictures of the preview to look at, which CI keeps for a day (ci.yml, server-e2e). The assistant is
// only in the build for a server, so this is not among the comparisons of `tests/e2e`.
import type { Page } from "@playwright/test";

import { fakeChat, fakeFindings, fakeProvider } from "../../src/lib/features/assistant/fake-chats";
import { boxOf, card } from "../e2e/canvas-behavior-pages";
import {
  compareElements,
  expectNoDifferences,
  themes,
  type Comparison,
} from "../e2e/design-parity-pages";
import { setUpThroughApi } from "./account-steps";
import {
  announcement,
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  findingBadge,
  findingTitle,
  openAssistantPreview,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";

// As in design-parity-assistant.spec.ts.
test.use({ launchOptions: { args: ["--disable-lcd-text"] } });

/** Has the page's server name the preview's provider and find what the preview's review found. */
async function answerAsPreview(page: Page, answerText: string): Promise<void> {
  await page.route("**/api/auth/session", async (route) => {
    const response = await route.fetch();
    const session = (await response.json()) as Record<string, unknown>;
    await route.fulfill({ response, json: { ...session, assistant: fakeProvider } });
  });
  await page.route("**/assistant/answers", (route) => {
    const events = [
      { type: "text", text: answerText },
      {
        type: "findings",
        findings: fakeFindings.map((finding) => ({
          title: finding.title,
          reason: finding.reason,
          table_ids: finding.tableIds,
          unknown_tables: finding.unknownTables,
          ops: finding.operations,
          change_problem: finding.changeProblem,
        })),
      },
      { type: "ended", messages_left: null },
    ];
    return route.fulfill({
      contentType: "text/event-stream",
      body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    });
  });
}

for (const theme of themes) {
  test(`AI-04.2 and CV-19.4 the cards of findings match the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const [question, answer] = fakeChat("assistant-findings")!.messages;
    await storeOnlineShop(real);
    await answerAsPreview(real, answer!.text);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.setViewportSize({ width: 1440, height: 1600 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openOnlineShop(real);
    await assistantTab(real).click();
    await assistantButton(real, "Continue").click();
    await askAssistant(real, question!.text);
    await expect(announcement(real)).toHaveText("The answer is finished.");
    await preview.bringToFront();
    await openAssistantPreview(preview, "assistant-findings");

    const comparisons: Comparison[] = [];
    const compare = async (label: string) => {
      for (const page of [preview, real]) {
        await page.bringToFront();
        await assistantField(page).focus();
        await assistantField(page).blur();
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
      }
      const selector = "[data-findings]";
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
    for (const page of [preview, real]) {
      // The core has said of both changes that they can be applied.
      await page.bringToFront();
      await expect(assistantPanel(page).locator('[data-finding-state="open"]')).toHaveCount(2);
    }
    await compare("the folded cards");
    for (const page of [preview, real]) {
      await page.bringToFront();
      for (const { title } of fakeFindings) {
        await findingTitle(page, title).click();
      }
      await expect(assistantPanel(page).locator("[data-finding-changes]")).toHaveCount(2);
      // Where the dots of an underline begin differs with how the page came to draw it.
      await page.locator("[data-locates-table]").evaluateAll((buttons) => {
        for (const button of buttons as HTMLElement[]) {
          button.style.textDecorationStyle = "solid";
        }
      });
    }
    await compare("the open cards");
    expectNoDifferences(comparisons);

    // The badges have the same size and place at their tables.
    const placesAtTables = async (page: Page) => {
      await page.bringToFront();
      await page.keyboard.press("ControlOrMeta+0");
      await expect(page.locator("[data-zoom-level]")).toContainText("100%");
      await assistantPanel(page).locator("[data-locates-table=orders]").first().click();
      await expect(findingBadge(page, "orders")).toBeInViewport();
      await page.waitForTimeout(500);
      const badge = await boxOf(findingBadge(page, "orders"));
      const table = await boxOf(card(page, "orders"));
      return [badge.x - table.x, badge.y - table.y, badge.width, badge.height].map(Math.round);
    };
    expect(await placesAtTables(real)).toEqual(await placesAtTables(preview));
  });
}

test.describe("pictures", () => {
  test.beforeEach(({ request }) => setUpThroughApi(request));

  for (const viewName of ["assistant-findings", "assistant-many-findings"]) {
    test(`Pictures of the preview's ${viewName}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openAssistantPreview(page, viewName);
      await page.keyboard.press("Shift+1");
      await assistantPanel(page).locator("[data-finding] h3 button").first().click();
      await expect(assistantPanel(page).locator("[data-finding-changes]")).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `test-results/pictures/${viewName}-${colorScheme}.png` });
      }
    });
  }
});
