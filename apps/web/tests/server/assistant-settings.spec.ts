// The Assistant section of /settings/instance (AI-01.1 to AI-01.3, AI-11.1, AI-11.2) against the real
// binary and a provider inside the test. The key is built at run time.
import type { APIRequestContext, Page } from "@playwright/test";

import { auditEvents } from "../e2e/audit-log-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  openInstanceSettings,
  openSignUpThroughApi,
  placesKeeping,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { startFakeAssistantProvider, turnForTestRequest } from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

const settingsPath = "/api/instance/assistant";
const providerKey = "key-of-a-test-".repeat(2);

const section = (page: Page) => page.getByRole("region", { name: "Assistant" });
const saveButton = (page: Page) =>
  section(page).getByRole("button", { name: "Save assistant settings" });
const testButton = (page: Page) =>
  section(page).getByRole("button", { name: "Send a test request" });
const savedNotice = (page: Page) => section(page).getByTestId("assistant-saved");
const assistantSwitch = (page: Page) =>
  section(page).getByRole("switch", { name: "Turn the assistant on" });
const keyField = (page: Page) => section(page).getByLabel("Key", { exact: true });
const modelField = (page: Page) => section(page).getByLabel("Model", { exact: true });

async function openSection(page: Page): Promise<void> {
  await signInPage(page, admin);
  await openInstanceSettings(page);
  await expect(assistantSwitch(page)).toBeVisible();
}

async function readSettings(request: APIRequestContext): Promise<Record<string, unknown>> {
  const answer = await request.get(settingsPath);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as Record<string, unknown>;
}

/** What the page's own browser is told about the assistant. */
async function shownProvider(page: Page): Promise<unknown> {
  const answer = await page.request.get("/api/auth/session");
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { assistant?: unknown }).assistant;
}

for (const kind of ["openai_compatible", "anthropic"] as const) {
  test(`AI-01.1 AI-11.1 the admin sets a provider of the kind ${kind} up, tests it and turns it on`, async ({
    page,
    request,
  }) => {
    const provider = await startFakeAssistantProvider(kind, turnForTestRequest);
    try {
      await setUpThroughApi(request);
      await openSection(page);
      await expect(assistantSwitch(page)).not.toBeChecked();
      await expect(saveButton(page)).toBeDisabled();
      await expect(testButton(page)).toBeDisabled();

      await section(page).getByLabel("Kind of provider").selectOption(kind);
      await section(page).getByLabel("Address").fill(provider.address);
      await modelField(page).fill("example-model");
      await keyField(page).fill(providerKey);
      await expect(section(page)).toContainText("travel unencrypted");
      const settingsAnswer = page.waitForResponse(
        (response) =>
          response.url().endsWith(settingsPath) && response.request().method() === "PUT",
      );
      await saveButton(page).click();
      expect(await (await settingsAnswer).text()).not.toContain(providerKey);
      await expect(savedNotice(page)).toHaveText("Assistant settings saved.");
      expect(await shownProvider(page)).toBeUndefined();

      await testButton(page).click();
      await expect(section(page).getByTestId("assistant-test-passed")).toContainText(
        "example-model read the whole request and called the tool.",
      );
      expect(provider.requests).toHaveLength(1);
      expect(provider.requests[0]?.key?.endsWith(providerKey)).toBe(true);

      await assistantSwitch(page).check();
      await saveButton(page).click();
      await expect(savedNotice(page)).toHaveText("Assistant settings saved.");
      expect(await readSettings(request)).toMatchObject({
        enabled: true,
        problem: null,
        kind,
        address: provider.address,
        model: "example-model",
        key_set: true,
      });
      expect(await shownProvider(page)).toEqual({
        host: provider.host,
        model: "example-model",
        key_owner: "instance",
      });

      await page.reload();
      await expect(assistantSwitch(page)).toBeChecked();
      await expect(section(page)).toContainText("A key is saved.");
      await expect(keyField(page)).toHaveValue("");
      expect(await page.content()).not.toContain(providerKey);
      expect(await placesKeeping(page, providerKey)).toEqual([]);
      await expectNoAxeViolationsInBothThemes(page, "the instance settings with an assistant");
    } finally {
      await provider.close();
    }
  });
}

test("AI-11.1 a key the provider refuses is said with its step, and with nothing of the key", async ({
  page,
  request,
}) => {
  const provider = await startFakeAssistantProvider("openai_compatible", () => ({
    status: 401,
    code: "invalid_api_key",
  }));
  try {
    await setUpThroughApi(request);
    const saved = await request.put(settingsPath, {
      data: { address: provider.address, model: "example-model", key: providerKey },
    });
    expect(saved.status()).toBe(200);
    await openSection(page);
    await testButton(page).click();
    const problem = section(page).getByTestId("form-problem");
    await expect(problem).toContainText("The test failed at signing in.");
    await expect(problem).toContainText("status 401 and the code invalid_api_key");
    expect(await page.content()).not.toContain(providerKey);
  } finally {
    await provider.close();
  }
});

test("AI-01.1 AI-01.2 a refused value shows under its field, and another address asks for the key again", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSection(page);
  await section(page).getByLabel("Address").fill("api.example.com");
  await modelField(page).fill("example-model");
  await saveButton(page).click();
  await expect(section(page).locator("#assistant-address-error")).toContainText(
    "Enter an address like https://api.example.com/v1",
  );
  await expect(section(page).getByLabel("Address")).toBeFocused();

  await section(page).getByLabel("Address").fill("https://api.example.com/v1");
  await keyField(page).fill(providerKey);
  await saveButton(page).click();
  await expect(savedNotice(page)).toHaveText("Assistant settings saved.");
  await section(page).getByLabel("Address").fill("https://api.example.net/v1");
  await saveButton(page).click();
  await expect(section(page).locator("#assistant-key-error")).toContainText("Enter the key again");
  await expect(keyField(page)).toBeFocused();
  expect((await readSettings(request)).address).toBe("https://api.example.com/v1");
});

test("AI-01.1 the audit log says which settings changed, in words and without a value", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const saved = await request.put(settingsPath, {
    data: { address: "https://api.example.com/v1", model: "example-model", key: providerKey },
  });
  expect(saved.status()).toBe(200);
  await signInPage(page, admin);
  await page.goto("/settings/audit");
  for (const setting of ["Address", "Model", "Key"]) {
    await expect(
      auditEvents(page).filter({
        hasText: `${admin.name} changed the setting Assistant, ${setting}`,
      }),
    ).toHaveCount(1);
  }
  const log = page.getByTestId("audit-log");
  await expect(log).not.toContainText("example-model");
  await expect(log).not.toContainText("api.example.com");
  await expect(log).not.toContainText(providerKey);
});

test.describe("with a provider from the environment", () => {
  test.use({
    serverSettings: {
      DBTABLESKETCH_ASSISTANT_KIND: "openai_compatible",
      DBTABLESKETCH_ASSISTANT_ADDRESS: "https://api.example.com/v1",
      DBTABLESKETCH_ASSISTANT_MODEL: "example-model",
      DBTABLESKETCH_ASSISTANT_KEY: providerKey,
    },
  });

  test("AI-01.3 what the environment sets is shown and cannot be changed", async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await openSection(page);
    await expect(assistantSwitch(page)).toBeChecked();
    await expect(assistantSwitch(page)).toBeDisabled();
    await expect(section(page).getByLabel("Kind of provider")).toBeDisabled();
    const address = section(page).getByLabel("Address");
    await expect(address).toHaveValue("https://api.example.com/v1");
    await expect(address).not.toBeEditable();
    await expect(section(page).locator("#assistant-address-hint")).toHaveText(
      "Set by the environment.",
    );
    await expect(keyField(page)).toHaveValue("");
    await expect(keyField(page)).not.toBeEditable();
    expect(await page.content()).not.toContain(providerKey);

    // The others are saved without the fields the server would refuse.
    await section(page).getByLabel("Messages a day for each person").fill("50");
    await saveButton(page).click();
    await expect(savedNotice(page)).toHaveText("Assistant settings saved.");
    expect((await readSettings(request)).messages_per_day).toBe(50);
  });
});

test("AI-01.1 a member never sees the section or asks for its settings", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  const askedPaths: string[] = [];
  page.on("request", (sent) => askedPaths.push(new URL(sent.url()).pathname));
  await page.goto("/settings/instance");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("region", { name: "Profile" })).toBeVisible();
  await expect(section(page)).toHaveCount(0);
  expect(askedPaths).not.toContain(settingsPath);
});
