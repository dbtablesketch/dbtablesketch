// The assistant from the admin's settings to the undone step, against the real binary and a provider
// inside the test: the admin sets a provider up on the page, a member of the shop's team asks for tables,
// looks at them, applies them and takes them back, and the admin sees both arrive.
import type { Page } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import { applyChanges, changeReview, expectReview, reviewRow } from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { openInstanceSettings } from "./account-steps";
import {
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  lastAnswer,
  openAiMenu,
  suggest,
  suggestionReviewTitle,
  viewChanges,
  wishlistOperations,
} from "./assistant-steps";
import {
  openOnlineShop,
  pageInAnotherBrowser,
  storedDiagram,
  storedDocument,
} from "./diagram-steps";
import {
  startFakeAssistantProvider,
  turnForTestRequest,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

/** On the admin's page: the provider is entered, tried and turned on. */
async function setProviderUp(adminPage: Page, address: string): Promise<void> {
  await openInstanceSettings(adminPage);
  const section = adminPage.getByRole("region", { name: "Assistant" });
  const saveButton = section.getByRole("button", { name: "Save assistant settings" });
  const savedNotice = section.getByTestId("assistant-saved");
  await section.getByLabel("Kind of provider").selectOption("openai_compatible");
  await section.getByLabel("Address").fill(address);
  await section.getByLabel("Model", { exact: true }).fill("example-model");
  await saveButton.click();
  await expect(savedNotice).toBeVisible();
  await section.getByRole("button", { name: "Send a test request" }).click();
  await expect(section.getByTestId("assistant-test-passed")).toBeVisible();
  await section.getByRole("switch", { name: "Turn the assistant on" }).check();
  await saveButton.click();
  await expect(saveButton).toBeDisabled();
  await expect(savedNotice).toBeVisible();
}

const tableNamed = (page: Page, name: string) =>
  page.locator("[data-table-node]").filter({ hasText: name });

async function storedTableNames(page: Page): Promise<string[]> {
  return (await storedDocument(page)).document.schema.tables.map(({ name }) => name);
}

test("AI-01.1 AI-07.2 AI-07.4 from the admin's settings to the undone step, while a second person sees each change arrive", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(120_000);
  let turns: ModelTurn[] = [];
  const provider = await startFakeAssistantProvider(
    "openai_compatible",
    (providerRequest) => turns.shift() ?? turnForTestRequest(providerRequest),
  );
  try {
    await shareShopWithMember(page, request, "edit");
    const adminPage = await pageInAnotherBrowser(browser, server.origin);
    await adminPage.setViewportSize({ width: 1600, height: 1000 });
    await adminPage.emulateMedia({ reducedMotion: "reduce" });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await setProviderUp(adminPage, provider.address);
    expect(provider.requests).toHaveLength(1);
    await openOnlineShop(adminPage);
    await adminPage.getByRole("button", { name: "Fit to view" }).click();
    await expect(card(adminPage, "coupons")).toHaveCount(1);

    await openOnlineShop(page);
    await (await openAiMenu(page)).first().click();
    await expect(assistantPanel(page)).toContainText(`Your messages go to ${provider.host}`);
    await assistantButton(page, "Continue").click();
    await expect(assistantField(page)).toBeFocused();
    expect(provider.requests).toHaveLength(1);

    turns = [suggest(wishlistOperations), { text: "Here are the wishlists." }];
    await askAssistant(page, "People ask for wishlists.");
    await expect(lastAnswer(page)).toContainText("Here are the wishlists.");
    await viewChanges(page).click();
    await expectReview(page, suggestionReviewTitle);
    await expect(reviewRow(page, "email renamed to email_address")).toBeVisible();
    // Nothing is there for anybody before Apply.
    expect((await storedDiagram(page)).revision).toBe(1);
    await expect(card(adminPage, "coupons")).toHaveCount(1);

    await applyChanges(page).click();
    await expect(changeReview(page)).toHaveCount(0);
    await expect(lastAnswer(page)).toContainText("Applied:");
    await expect(card(adminPage, "coupons")).toHaveCount(0);
    await adminPage.getByRole("button", { name: "Fit to view" }).click();
    await expect(tableNamed(adminPage, "wishlists")).toHaveCount(1);
    await expect.poll(() => storedTableNames(page)).toContain("wishlists");

    await assistantButton(page, "Undo all").click();
    await expect(lastAnswer(page)).toContainText("Undone:");
    await expect(tableNamed(adminPage, "wishlists")).toHaveCount(0);
    await expect(card(adminPage, "coupons")).toHaveCount(1);
    await expect.poll(() => storedTableNames(page)).not.toContain("wishlists");
    expect(await storedTableNames(page)).toContain("coupons");
    await adminPage.context().close();
  } finally {
    await provider.close();
  }
});
