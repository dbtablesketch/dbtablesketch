// A person's own AI key in the design preview (AI-13): the section of their settings, what the admin
// decides, the entry of the AI menu and the line above the chat. The static build has none of the
// person's side, so these run on the build for a server.
import type { Locator, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { expectNoSidewaysScrolling } from "../e2e/team-groups-pages";
import { setUpThroughApi } from "./account-steps";
import {
  aiMenuButton,
  assistantPanel,
  assistantTab,
  expectPanelAccessible,
  openAiMenu,
  openAssistantPreview,
} from "./assistant-steps";
import { openDesignPreview, skipWithoutDesignPreview } from "./design-preview-steps";
import { rightPanel } from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.beforeEach(skipWithoutDesignPreview);
// Until the server is set up every page leads to its setup, and then these pages lead to Sign in. The
// page's own requests share its cookies, so the admin is signed in on it.
test.beforeEach(({ page }) => setUpThroughApi(page.request));

const ownKeyAddress = "/design-preview/own-ai-key";
const adminAddress = "/design-preview/assistant";

const ownKeySection = (page: Page): Locator =>
  page.getByRole("region", { name: "Your own AI key", exact: true });
const rulesSection = (page: Page): Locator =>
  page.getByRole("region", { name: "People's own keys", exact: true });
const button = (within: Locator | Page, name: string): Locator =>
  within.getByRole("button", { name, exact: true });
const keyField = (page: Page): Locator => ownKeySection(page).getByLabel("Key", { exact: true });

/** Each state of the person's section and a text only it has. */
const ownKeyStates = [
  { name: "none", text: "You get one in your account at the provider." },
  { name: "set", text: "A key is set." },
  { name: "with-server", text: "Use the server's AI in place of my key" },
  { name: "uses-server", text: "example-model at api.example.com" },
  { name: "turned-off", text: "turned off people's own keys" },
  { name: "address-gone", text: "removed its provider from the list" },
  { name: "not-encrypted", text: "The connection to this provider is not encrypted" },
  { name: "uses-missing-server", text: "The server has no AI now" },
  { name: "key-again", text: "it has to be entered again" },
  { name: "last-failure", text: "Status 401, code assistant_key_refused." },
  { name: "test-passed", text: "claude-sonnet-5-6 read the whole request" },
  { name: "test-failed-connect", text: "The test failed at the connection." },
  { name: "test-failed-tls", text: "The test failed at securing the connection." },
  { name: "test-failed-sign-in", text: "status 401 and the code invalid_api_key" },
  { name: "test-failed-model", text: "The test failed at the model." },
  { name: "test-failed-tools", text: "The test failed at calling a tool." },
  { name: "test-failed-context", text: "The test failed at the length of the request." },
];

const rulesStates = [
  { name: "own-keys", text: "Models to try out" },
  { name: "own-keys-off", text: "Company models" },
  { name: "own-keys-no-addresses", text: "None yet." },
  { name: "own-keys-environment", text: "Set by the environment." },
];

const sections = [
  ...ownKeyStates.map((state) => ({ ...state, address: ownKeyAddress, section: ownKeySection })),
  ...rulesStates.map((state) => ({ ...state, address: adminAddress, section: rulesSection })),
];

/** A picture to look at, which CI keeps for a day (ci.yml, server-e2e). */
async function takePictures(page: Page, target: Locator, name: string): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.evaluate(() => document.fonts.ready);
    await target.screenshot({ path: `test-results/pictures/${name}-${colorScheme}.png` });
  }
}

for (const { name, text, address, section } of sections) {
  test(`AI-13.1 AI-13.5 the preview's ${name} fits a phone, has its pictures, and axe finds nothing`, async ({
    page,
  }) => {
    for (const [screen, viewport] of [
      ["wide", { width: 1280, height: 900 }],
      ["phone", { width: 360, height: 700 }],
    ] as const) {
      await page.setViewportSize(viewport);
      await page.goto(`${address}/${name}`);
      await expect(section(page)).toContainText(text);
      await expectNoSidewaysScrolling(page);
      await takePictures(page, section(page), `own-ai-key-${name}-${screen}`);
    }
    await expectNoAxeViolationsInBothThemes(page, `own AI key ${name}`);
  });
}

test("AI-13.1 a person sets a key by keyboard, which is never filled in again, and deletes it", async ({
  page,
}) => {
  await page.goto(`${ownKeyAddress}/none`);
  const section = ownKeySection(page);
  await expect(section).toContainText("kept encrypted on this server");
  await expect(section).toContainText("Your questions are paid with it");
  await expect(section).toContainText("sends the chat and the schema of the diagram");
  await expect(button(section, "Send a test request")).toBeDisabled();

  const provider = section.getByRole("combobox", { name: "Provider" });
  await provider.selectOption("anthropic");
  await expect(section).toContainText("like claude-sonnet-5-6");
  await provider.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.type("example-model");
  await page.keyboard.press("Enter");
  await expect(keyField(page)).toBeFocused();
  await expect(section).toContainText("Enter a key.");
  await page.keyboard.type("a-key-of-the-test");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("own-ai-key-notice")).toHaveText("Your AI key is saved.");
  await expect(keyField(page)).toHaveCount(0);
  expect(await page.content()).not.toContain("a-key-of-the-test");

  await button(section, "Replace").press("Enter");
  await expect(keyField(page)).toBeFocused();
  await expect(keyField(page)).toHaveValue("");
  await button(section, "Keep the saved key").press("Enter");
  await expect(button(section, "Replace")).toBeFocused();

  await button(section, "Delete").press("Enter");
  await button(page.getByRole("dialog"), "Delete key").press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("own-ai-key-notice")).toHaveText("Your AI key is deleted.");
  await expect(section.getByRole("heading", { name: "Your own AI key" })).toBeFocused();
  await expect(keyField(page)).toBeVisible();
});

test("AI-13.4 the switch for the server's AI is there only where the admin has a provider", async ({
  page,
}) => {
  const instanceSwitch = page.getByRole("switch", {
    name: "Use the server's AI in place of my key",
  });
  await page.goto(`${ownKeyAddress}/set`);
  await expect(ownKeySection(page)).toContainText("A key is set.");
  await expect(instanceSwitch).toHaveCount(0);
  await page.goto(`${ownKeyAddress}/with-server`);
  await expect(instanceSwitch).not.toBeChecked();
  await instanceSwitch.press("Space");
  await button(page, "Save AI key").click();
  await expect(page.getByTestId("own-ai-key-notice")).toContainText("go to the server's AI");
  await expect(ownKeySection(page)).toContainText("A key is set.");
});

test("AI-13.5 while own keys are off a person can only delete theirs", async ({ page }) => {
  await page.goto(`${ownKeyAddress}/turned-off`);
  const section = ownKeySection(page);
  await expect(button(section, "Delete")).toBeVisible();
  await expect(section.getByRole("button")).toHaveCount(1);
  await expect(section.getByRole("combobox")).toHaveCount(0);
});

test("AI-13.5 the admin adds an address and is asked before removing one that people use", async ({
  page,
}) => {
  await page.goto(`${adminAddress}/own-keys`);
  const section = rulesSection(page);
  const addresses = page.getByTestId("own-key-addresses");
  const notice = page.getByTestId("own-key-rules-notice");
  await section.getByRole("textbox", { name: "Name" }).fill("Local models");
  await section.getByRole("textbox", { name: "Address" }).fill("http://localhost:11434/v1");
  await expect(section).toContainText("travel unencrypted");
  await button(section, "Add address").press("Enter");
  await expect(notice).toHaveText("Local models is in the list.");
  await expect(addresses.getByRole("listitem")).toHaveCount(3);
  await expect(section.getByRole("textbox", { name: "Name" })).toBeFocused();

  await button(section, "Remove Models to try out").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(addresses.getByRole("listitem")).toHaveCount(2);

  await button(section, "Remove Company models").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("3 people have a key for it.");
  await button(dialog, "Cancel").click();
  await expect(button(section, "Remove Company models")).toBeFocused();
  await button(section, "Remove Company models").click();
  await button(dialog, "Remove address").click();
  await expect(addresses.getByRole("listitem")).toHaveCount(1);
  await expect(
    section.getByRole("heading", { name: "More addresses to choose from" }),
  ).toBeFocused();

  const allowedSwitch = section.getByRole("switch", { name: "People can use their own key" });
  await allowedSwitch.press("Space");
  await expect(notice).toHaveText("People's own keys are not used any more.");
  await expect(allowedSwitch).not.toBeChecked();
});

test("AI-13.6 the AI menu has Use your own AI key without an assistant, and it opens the section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDesignPreview(page, "?show=own-ai-key");
  await expect(aiMenuButton(page)).toBeVisible();
  await expect(assistantTab(page)).toHaveCount(0);
  const items = await openAiMenu(page);
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText("Use your own AI key");
  await expectNoAxeViolationsInBothThemes(page, "the AI menu", true);
  await takePictures(page, page.getByRole("menu"), "own-ai-key-menu");
  await items.first().click();
  await expect(ownKeySection(page)).toBeVisible();
});

const panelStates = [
  { name: "assistant-own-key", text: "Your own key: own-example-model at models.example.net" },
  { name: "assistant-server-key", text: "The server's AI: example-model at api.example.com" },
  { name: "assistant-own-key-consent", text: "Your own key pays for your questions." },
  { name: "assistant-own-key-refused", text: "The provider refused your own key." },
  {
    name: "assistant-own-key-out-of-credit",
    text: "Your account at the provider is out of credit",
  },
];

for (const { name, text } of panelStates) {
  test(`AI-13.4 the panel's ${name} names whose key is used, and axe finds nothing`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAssistantPreview(page, name);
    await expect(assistantPanel(page)).toContainText(text);
    await expect(page.locator("[data-assistant-key-owner]")).toBeVisible();
    await expect(assistantPanel(page).getByRole("link", { name: "Change" })).toHaveAttribute(
      "href",
      "/design-preview/own-ai-key/set",
    );
    await expectPanelAccessible(page, name);
    await takePictures(page, rightPanel(page), name);
    await page.setViewportSize({ width: 360, height: 700 });
    await openAssistantPreview(page, name);
    await takePictures(page, assistantPanel(page), `${name}-phone`);
  });
}
