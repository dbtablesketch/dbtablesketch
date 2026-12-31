// Where people can use an AI key of their own and where not (AI-13.5, AI-13.6), against the real binary:
// the entry of the AI menu, the section of the settings, and what the admin decides.
import type { Page } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
import { expectEmbed } from "../e2e/embed-pages";
import { expectSharedView } from "../e2e/shared-view-pages";
import { paletteOptions, searchInPalette } from "../e2e/switch-diagram-pages";
import { openInstanceSettings, setUpThroughApi } from "./account-steps";
import {
  assistantPanel,
  assistantTab,
  expectNoAssistant,
  followPanelCode,
  openAiMenu,
} from "./assistant-steps";
import { openOnlineShop, openOnlineShopFromServer, storeOnlineShop } from "./diagram-steps";
import {
  allowOwnKeys,
  listAddresses,
  ownKeyButton,
  ownKeyPath,
  ownKeyRules,
  ownKeySection,
  saveOwnKey,
} from "./own-ai-key-steps";
import { expect, test } from "./server-fixture";
import { shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const exampleAddress = "https://models.example.com/v1";
const ownKeyEntry = "Use your own AI key";

/** The account page once everything on it was asked for. */
async function openAccountPage(page: Page): Promise<void> {
  const keyAnswer = page.waitForResponse(`**${ownKeyPath}`);
  await page.goto("/settings/account");
  await keyAnswer;
  await expect(page.getByRole("region", { name: "Session" })).toBeVisible();
}

test("AI-13.6 without a provider of the admin the AI menu leads to the section, and there is no panel", async ({
  page,
}) => {
  const hasPanelCode = followPanelCode(page);
  await openOnlineShopFromServer(page);
  const items = await openAiMenu(page);
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText(ownKeyEntry);
  await expect(assistantTab(page)).toHaveCount(0);
  await expect(assistantPanel(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await searchInPalette(page, "own ai key");
  await expect(paletteOptions(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  expect(await hasPanelCode()).toBe(false);

  await (await openAiMenu(page)).first().click();
  await expect(page).toHaveURL(/\/settings\/account#own-ai-key$/);
  await expect(ownKeySection(page).getByRole("heading", { name: "Your own AI key" })).toBeFocused();
});

test("AI-13.6 with own keys off too neither the entry nor the section is there", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await allowOwnKeys(page.request, false);
  await openOnlineShop(page);
  await expectNoAssistant(page);
  await openAccountPage(page);
  await expect(ownKeySection(page)).toHaveCount(0);
  await expect(page.getByText(/AI key/)).toHaveCount(0);
});

test("AI-13.5 whoever has a key while own keys are off sees why it is not used, and can delete it", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const ids = await listAddresses(page.request, { "Company models": exampleAddress });
  await saveOwnKey(page.request, ids["Company models"]!);
  await allowOwnKeys(page.request, false);
  await openAccountPage(page);
  await expect(page.getByTestId("own-ai-key-rests")).toContainText("turned off people's own keys");
  await expect(ownKeySection(page).getByRole("button")).toHaveCount(1);
  await ownKeyButton(page, "Delete").click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete key", exact: true }).click();
  await expect(page.getByTestId("own-ai-key-notice")).toHaveText("Your AI key is deleted.");
  await page.reload();
  await expect(page.getByRole("region", { name: "Session" })).toBeVisible();
  await expect(ownKeySection(page)).toHaveCount(0);
});

test("AI-13.5 the admin adds an address, turns own keys off and removes what somebody uses", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await openInstanceSettings(page);
  const rules = ownKeyRules(page);
  const notice = page.getByTestId("own-key-rules-notice");
  const allowedSwitch = rules.getByRole("switch", { name: "People can use their own key" });
  await expect(allowedSwitch).toBeChecked();
  await rules.getByRole("textbox", { name: "Name" }).fill("Company models");
  await rules.getByRole("textbox", { name: "Address" }).fill("https://models.example.com/v1?a=b");
  await rules.getByRole("button", { name: "Add address" }).click();
  await expect(rules.getByTestId("form-problem")).toContainText("without a sign-in");
  await rules.getByRole("textbox", { name: "Address" }).fill(exampleAddress);
  await rules.getByRole("button", { name: "Add address" }).click();
  await expect(notice).toHaveText("Company models is in the list.");

  const settings = (await (await page.request.get(ownKeyPath)).json()) as {
    providers: { id: string; name: string }[];
  };
  const listed = settings.providers.find(({ name }) => name === "Company models");
  await saveOwnKey(page.request, listed!.id);
  await page.reload();
  await allowedSwitch.uncheck();
  await expect(notice).toHaveText("People's own keys are not used any more.");
  await page.reload();
  await expect(allowedSwitch).not.toBeChecked();

  await rules.getByRole("button", { name: "Remove Company models" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1 person has a key for it.");
  await dialog.getByRole("button", { name: "Remove address" }).click();
  await expect(notice).toHaveText("Company models is not in the list any more.");
  await expect(rules).toContainText("None yet.");
});

test.describe("with own keys from the environment", () => {
  test.use({
    serverSettings: {
      DBTABLESKETCH_ASSISTANT_OWN_KEYS_ALLOWED: "true",
      DBTABLESKETCH_ASSISTANT_OWN_KEY_ADDRESSES: `Company models | anthropic | ${exampleAddress}`,
    },
  });

  test("AI-13.5 what the environment sets is shown and cannot be changed", async ({ page }) => {
    await setUpThroughApi(page.request);
    await openInstanceSettings(page);
    const rules = ownKeyRules(page);
    await expect(page.getByTestId("own-key-addresses")).toContainText(exampleAddress);
    await expect(rules.getByRole("switch")).toBeDisabled();
    await expect(rules.getByRole("button")).toHaveCount(0);
    await expect(rules.getByRole("textbox")).toHaveCount(0);
    await expect(rules).toContainText("Set by the environment.");
  });
});

test("AI-13.6 the shared view, an embed and the playground never have the entry, for somebody who could use a key", async ({
  page,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const askedPaths: string[] = [];
  page.on("request", (request) => askedPaths.push(new URL(request.url()).pathname));
  const ownKeyWords = page.getByText(/own AI key/i);

  await page.goto(`/s/${shareId}`);
  await expectSharedView(page, "Online shop");
  await expect(ownKeyWords).toHaveCount(0);
  await page.goto(`/embed/${shareId}`);
  await expectEmbed(page.mainFrame(), "Online shop");
  await expect(ownKeyWords).toHaveCount(0);

  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  await expect(await openAiMenu(page)).toHaveCount(2);
  await expect(ownKeyWords).toHaveCount(0);
  expect(askedPaths).not.toContain(ownKeyPath);

  // The editor has it, so what is looked for above is the right thing.
  await page.keyboard.press("Escape");
  await openOnlineShop(page);
  await expect(await openAiMenu(page)).toHaveCount(3);
  await expect(ownKeyWords).toHaveCount(1);
});
