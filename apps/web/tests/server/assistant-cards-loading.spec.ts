// The cards of an answer are loaded with the first answer that has any (AI-01.7), against the real binary and
// a provider inside the test: not before, again after a failure, and before a kept chat is drawn.
import type { Page, Route } from "@playwright/test";

import {
  askAssistant,
  assistantPanel,
  assistantTab,
  expectKeptChat,
  findingTitle,
  lastAnswer,
  openAgreedAssistant,
  reportFindings,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

const title = "Nobody knows who changed a price";
const review: ModelTurn[] = [
  reportFindings([{ title, reason: "Somebody has to decide.", tables: ["products"] }]),
  { text: "I found one thing." },
];

let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

test.beforeEach(async () => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Eight tables." },
  );
});
test.afterEach(async ({ page }) => {
  // Other scripts can still be on their way through the route of `catchCardsCode`.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await provider.close();
});

async function openShopWithAssistant(page: Page): Promise<void> {
  await storeOnlineShop(page);
  await setAssistant(page.request, provider);
  await openOnlineShop(page);
}

/** Has every request for the script with the cards answered by `answerCards`, and counts them. */
async function catchCardsCode(
  page: Page,
  answerCards: (route: Route) => Promise<void>,
): Promise<() => number> {
  let requestCount = 0;
  await page.route(
    (address) => address.pathname.endsWith(".js"),
    async (route) => {
      const response = await route.fetch();
      if ((await response.text()).includes("data-show-dismissed")) {
        requestCount += 1;
        await answerCards(route);
      } else {
        await route.fulfill({ response });
      }
    },
  );
  return () => requestCount;
}

test("AI-01.7 the code of the cards comes with the first answer that has one", async ({ page }) => {
  const cardsRequestCount = await catchCardsCode(page, (route) => route.continue());
  await openShopWithAssistant(page);
  await openAgreedAssistant(page);
  await askAssistant(page, "How many tables are there?");
  await expect(lastAnswer(page)).toContainText("Eight tables.");
  expect(cardsRequestCount()).toBe(0);

  turns = [...review];
  await askAssistant(page, "Review this schema.");
  await expect(findingTitle(page, title)).toBeVisible();
  expect(cardsRequestCount()).toBeGreaterThan(0);
});

test("AI-01.7 cards that could not be loaded are offered again, and the first one gets the focus", async ({
  page,
}) => {
  let isReachable = false;
  await catchCardsCode(page, (route) => (isReachable ? route.continue() : route.abort()));
  await openShopWithAssistant(page);
  await openAgreedAssistant(page);
  turns = [...review];
  await askAssistant(page, "Review this schema.");
  await expect(lastAnswer(page)).toContainText("I found one thing.");
  await expect(lastAnswer(page).getByRole("alert")).toHaveText(
    "What this answer offers could not be loaded.",
  );
  await expect(findingTitle(page, title)).toHaveCount(0);

  isReachable = true;
  await lastAnswer(page).getByRole("button", { name: "Try again", exact: true }).press("Enter");
  await expect(findingTitle(page, title)).toBeFocused();
  await expect(lastAnswer(page).getByRole("alert")).toHaveCount(0);
});

test("AI-01.7 a kept chat is drawn once its cards are there, so that nothing in it moves", async ({
  page,
}) => {
  await openShopWithAssistant(page);
  await openAgreedAssistant(page);
  turns = [...review];
  await askAssistant(page, "Review this schema.");
  await expect(findingTitle(page, title)).toBeVisible();
  await expectKeptChat(page, title);

  let letCardsCome = () => {};
  const cardsMayCome = new Promise<void>((resolve) => (letCardsCome = resolve));
  const cardsRequestCount = await catchCardsCode(page, async (route) => {
    await cardsMayCome;
    await route.continue();
  });
  await page.reload();
  await assistantTab(page).click();
  await expect.poll(cardsRequestCount).toBeGreaterThan(0);
  await expect(assistantPanel(page)).toHaveCount(0);
  letCardsCome();
  await expect(assistantPanel(page)).toBeVisible();
  await expect(findingTitle(page, title)).toBeVisible();
});
